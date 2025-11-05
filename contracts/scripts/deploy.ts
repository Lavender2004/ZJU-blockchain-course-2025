import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);

  // 1. 部署 EasyToken（ERC20）
  const Token = await ethers.getContractFactory("EasyToken");
  const token = await Token.deploy();
  console.log("EasyToken deployed to:", token.target);

  // 2. 部署 LotteryTicket（ERC721）
  const Ticket = await ethers.getContractFactory("LotteryTicket");
  const ticket = await Ticket.deploy(deployer.address);
  console.log("LotteryTicket deployed to:", ticket.target);

  // 3. 部署 LotteryManager（主逻辑合约）
  const Manager = await ethers.getContractFactory("LotteryManager");
  const manager = await Manager.deploy(ticket.target, token.target);
  console.log("LotteryManager deployed to:", manager.target);

  // 4. 转移 NFT 所有权
  const tx = await ticket.transferOwnership(manager.target);
  await tx.wait();
  console.log("Ownership of LotteryTicket transferred to LotteryManager");
}

main().catch((error) => {
  console.error("Deployment failed:", error);
  process.exitCode = 1;
});
