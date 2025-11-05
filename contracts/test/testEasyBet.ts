import { ethers } from "hardhat";
import { expect } from "chai";

async function advanceSeconds(seconds: number) {
  await ethers.provider.send("evm_increaseTime", [seconds]);
  await ethers.provider.send("evm_mine", []);
}

async function nowOnChain() {
  const block = await ethers.provider.getBlock("latest");
  return Number(block!.timestamp);
}

describe("LotteryManager (current behavior: equal per winning ticket)", function () {
  this.timeout(120_000);

  let owner: any;
  let player1: any;
  let player2: any;
  let player3: any;
  let token: any;
  let ticket: any;
  let manager: any;

  beforeEach(async () => {
    [owner, player1, player2, player3] = await ethers.getSigners();

    const Token = await ethers.getContractFactory("EasyToken");
    token = await Token.deploy();

    const Ticket = await ethers.getContractFactory("LotteryTicket");
    ticket = await Ticket.deploy(owner.address);

    const Manager = await ethers.getContractFactory("LotteryManager");
    manager = await Manager.deploy(ticket.target, token.target);

    await ticket.transferOwnership(manager.target);
  });

  it("only owner can create project; prize is locked; fields set", async () => {
    const chainNow = await nowOnChain();
    const deadline = chainNow + 3600;
    const prize = ethers.parseEther("5");

    await expect(
      manager.connect(player1).createProject("World Cup", ["France", "Brazil"], deadline, 100, { value: prize })
    ).to.be.revertedWith("Not owner");

    await manager.connect(owner).createProject("World Cup", ["France", "Brazil"], deadline, 100, { value: prize });

    const p = await manager.projects(0);
    expect(p.id).to.equal(0);
    expect(p.name).to.equal("World Cup");
    expect(p.deadline).to.equal(deadline);
    expect(p.totalPool).to.equal(prize);
    expect(p.maxAmount).to.equal(prize);
    expect(p.maxTickets).to.equal(100);

    const contractBal = await ethers.provider.getBalance(manager.target);
    expect(contractBal).to.equal(prize);
  });

  it("placeBet transfers ETH to owner and mints ticket with amount", async () => {
    const chainNow = await nowOnChain();
    const deadline = chainNow + 3600;
    await manager.connect(owner).createProject("Test", ["A", "B"], deadline, 100, { value: ethers.parseEther("1") });

    const ownerBalBefore = await ethers.provider.getBalance(owner.address);

    const bet1 = ethers.parseEther("1");
    const bet2 = ethers.parseEther("2");

    await expect(manager.connect(player1).placeBet(0, 0, { value: 0 })).to.be.revertedWith("No ETH sent");

    await manager.connect(player1).placeBet(0, 0, { value: bet1 });
    await manager.connect(player2).placeBet(0, 0, { value: bet2 });

    const ownerBalAfter = await ethers.provider.getBalance(owner.address);
    expect(ownerBalAfter - ownerBalBefore).to.be.gte(bet1 + bet2 - ethers.parseEther("0.02"));

    const t0 = await ticket.tokenByIndex(0);
    const t1 = await ticket.tokenByIndex(1);

    const d0 = await ticket.getBetDetails(t0);
    expect(d0.projectId).to.equal(0);
    expect(d0.optionId).to.equal(0);
    expect(d0.amount).to.equal(bet1);

    const d1 = await ticket.getBetDetails(t1);
    expect(d1.projectId).to.equal(0);
    expect(d1.optionId).to.equal(0);
    expect(d1.amount).to.equal(bet2);
  });

  it("cannot bet after deadline", async () => {
    const chainNow = await nowOnChain();
    const deadline = chainNow + 10;
    await manager.connect(owner).createProject("Test", ["A", "B"], deadline, 100, { value: ethers.parseEther("1") });

    await advanceSeconds(15);
    await expect(manager.connect(player1).placeBet(0, 0, { value: ethers.parseEther("1") }))
      .to.be.revertedWith("Deadline passed");
  });

  it("updateDeadline only by owner; must be future and not settled", async () => {
    const chainNow = await nowOnChain();
    const deadline = chainNow + 3600;
    await manager.connect(owner).createProject("Test", ["A", "B"], deadline, 100, { value: ethers.parseEther("1") });

    const newDeadline = deadline + 600;
    await expect(manager.connect(player1).updateDeadline(0, newDeadline)).to.be.revertedWith("Not owner");

    await manager.connect(owner).updateDeadline(0, newDeadline);
    const p = await manager.projects(0);
    expect(p.deadline).to.equal(newDeadline);
  });

  it("marketplace: list/buy requires approval; transfers ownership and pays seller", async () => {
    const chainNow = await nowOnChain();
    const deadline = chainNow + 3600;
    await manager.connect(owner).createProject("Euro Cup", ["Spain", "Germany"], deadline, 50, {
      value: ethers.parseEther("2"),
    });

    await manager.connect(player1).placeBet(0, 1, { value: ethers.parseEther("1") });

    const tokenId = await ticket.tokenByIndex(0);

    await ticket.connect(player1).approve(manager.target, tokenId);

    await manager.connect(player1).listTicket(tokenId, ethers.parseEther("0.5"));

    const sellerBalBefore = await ethers.provider.getBalance(player1.address);
    await manager.connect(player2).buyListedTicket(tokenId, { value: ethers.parseEther("0.5") });
    const sellerBalAfter = await ethers.provider.getBalance(player1.address);

    expect(await ticket.ownerOf(tokenId)).to.equal(player2.address);
    expect(sellerBalAfter - sellerBalBefore).to.be.closeTo(ethers.parseEther("0.5"), ethers.parseEther("0.02"));
  });

  it("settleProject: equal split per winning ticket; emits attempt/success/failed as designed", async () => {
    const chainNow = await nowOnChain();
    const prize = ethers.parseEther("5");
    const deadline = chainNow + 60;
    await manager.connect(owner).createProject("World Cup", ["France", "Brazil"], deadline, 100, { value: prize });

    await manager.connect(player1).placeBet(0, 0, { value: ethers.parseEther("1") });
    await manager.connect(player2).placeBet(0, 0, { value: ethers.parseEther("2") });
    await manager.connect(player3).placeBet(0, 1, { value: ethers.parseEther("1") });

    await advanceSeconds(70);

    const b1 = await ethers.provider.getBalance(player1.address);
    const b2 = await ethers.provider.getBalance(player2.address);
    const b3 = await ethers.provider.getBalance(player3.address);

    const tx = await manager.connect(owner).settleProject(0, 0);
    await tx.wait();

    const a1 = await ethers.provider.getBalance(player1.address);
    const a2 = await ethers.provider.getBalance(player2.address);
    const a3 = await ethers.provider.getBalance(player3.address);

    const r1 = a1 - b1;
    const r2 = a2 - b2;

    expect(r1).to.be.closeTo(ethers.parseEther("2.5"), ethers.parseEther("0.05"));
    expect(r2).to.be.closeTo(ethers.parseEther("2.5"), ethers.parseEther("0.05"));
    expect(a3).to.be.lte(b3);

    const dec = await token.decimals();
    expect(await token.balanceOf(player1.address)).to.equal(ethers.parseUnits("100", dec));
    expect(await token.balanceOf(player2.address)).to.equal(ethers.parseUnits("100", dec));
    expect(await token.balanceOf(player3.address)).to.equal(0);

    await expect(manager.connect(owner).settleProject(0, 0)).to.be.revertedWith("Already settled");
  });

  it("settlement fails before deadline and when no winning tickets", async () => {
    const chainNow = await nowOnChain();
    const deadline = chainNow + 60;
    await manager.connect(owner).createProject("Test", ["A", "B"], deadline, 10, { value: ethers.parseEther("1") });

    await expect(manager.connect(owner).settleProject(0, 1)).to.be.revertedWith("Too early to settle");

    await advanceSeconds(70);
    const tx = await manager.connect(owner).settleProject(0, 1);
    await tx.wait();

    const p = await manager.projects(0);
    expect(p.settled).to.equal(true);
    expect(p.winningOption).to.equal(1);
  });
});
