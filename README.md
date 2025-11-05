# ZJU-blockchain-course-2025

## 1 如何运行

1.在本地启动ganache应用。

2.在`./contracts`中安装需要的依赖，运行如下命令：

```
npm install
```

3.在`./contracts`中编译合约，运行如下命令：

```
npx hardhat compile
```

4.在本地网络上部署合约：

```
npx hardhat run scripts/deploy.ts --network localhost
```

5.将部署地址复制到`./frontend/src/utils/contracts.ts`的如下代码中：

```
const EasyTokenAddress = "";
const LotteryManagerAddress = "";
const LotteryTicketAddress = "";
```

并将`LotteryManager`部署地址复制到`./frontend/src/constants/contractAddress.ts`中。

6.如果`./frontend/src/abis`中没有文件或未更新，将`./contracts/artifacts/contracts/EasyToken.sol/EasyToken.json`复制粘贴至`./frontend/src/abis`中。（其他两个合约同理）

7.在./frontend目录下安装需要的依赖，运行如下命令：

```
npm install
```

8.在./frontend目录下启动前端，运行如下命令：

```
npm start
```

9.浏览器访问 http://localhost:3000即可使用。

## 2 功能实现分析

#### 1.项目创建（公证人）

公证人可以创建新项目，设置名称、选项、截止时间、总金额、彩票份额。

在合约`LotteryManager.sol`中定义了`createProject`方法，只有合约的公证人才能调用。该方法接收项目名称、选项数组、截止时间和彩票份额作为参数，并通过`payable`接收ETH作为奖池资金。调用时会在链上存储一个新的`Project`结构体（包含ID、名称、选项、截止时间、是否结算、获胜选项、奖池金额、最大金额、最大彩票份额等），并自增项目ID。具体代码如下：

```
function createProject(
    string memory name,
    string[] memory options,
    uint256 deadline,
    uint256 maxTickets
) external payable onlyOwner {
    require(msg.value > 0, "Must provide ETH as prize pool");

    projects[nextProjectId] = Project(
        nextProjectId,
        name,
        options,
        deadline,
        false,
        0,
        msg.value,
        msg.value,
        maxTickets
    );

    nextProjectId++;
}
```

前端在`NotaryPage.tsx`中提供了一个表单，公证人输入项目名称、选项、截止时间、总金额和份额后，点击“创建项目”按钮。前端会将截止时间转为时间戳、金额转为Wei，并将选项字符串拆分为数组，然后通过合约实例调用`createProject`方法，并在交易参数中传入 `{ value: amountInWei }`。交易成功后，前端会清空表单并调用`fetchProjects()`刷新项目列表。相关代码如下：

```
async function handleCreateProject() {
  if (!name || !options || !deadline || !maxAmount || !maxTickets) {
    alert("请填写完整信息");
    return;
  }

  const optionArray = options.split(",").map((opt) => opt.trim());
  const deadlineTimestamp = Math.floor(new Date(deadline).getTime() / 1000);
  const amountInWei = ethers.parseEther(maxAmount);
  const tickets = parseInt(maxTickets);

  setCreating(true);
  try {
    const { manager } = await getContracts();
    const tx = await manager.createProject(
      name,
      optionArray,
      deadlineTimestamp,
      tickets,
      { value: amountInWei }
    );
    await tx.wait();
    alert("项目创建成功");
    setName(""); setOptions(""); setDeadline(""); setMaxAmount(""); setMaxTickets("");
    fetchProjects();
  } catch {
    alert("创建失败，请检查钱包连接或合约状态");
  } finally {
    setCreating(false);
  }
}
```

#### 2.购买彩票（玩家）

普通用户可以选择项目和选项，支付ETH购买彩票。每张彩票是一个ERC721 NFT，记录下注信息（项目 ID、选项 ID、金额）。

合约中，`LotteryManager.sol`的`placeBet`函数负责接收ETH、校验截止时间、转账给公证人，并调用`LotteryTicket.mint`铸造NFT彩票。相关代码如下：

```
function placeBet(uint256 projectId, uint256 optionId) external payable {
        Project storage p = projects[projectId];
        require(block.timestamp < p.deadline, "Deadline passed");
        require(msg.value > 0, "No ETH sent");

        (bool success, ) = payable(owner).call{value: msg.value}("");
        require(success, "Transfer to owner failed");

        ticket.mint(msg.sender, projectId, optionId, msg.value);
    }
```

前端通过`handleBet`将用户选择的选项和下注金额（ETH）传递给合约的`placeBet`方法，从而完成购买彩票的流程。相关代码如下：

```
async function handleBet(projectId: number) {
    const optionId = selectedOption[projectId];
    if (optionId === undefined) {
      alert("请选择一个选项");
      return;
    }

    setLoading(true);
    try {
      const { manager } = await getContracts();
      await manager.placeBet(projectId, optionId, {
        value: ethers.parseEther("1"),
      });
      alert("下注成功！");
    } catch (err) {
      console.error("下注失败", err);
      alert("下注失败，请检查钱包连接或合约状态");
    } finally {
      setLoading(false);
    }
  }
```

#### 3.查看彩票（玩家）

用户可以在“我的彩票”页面查看自己持有的彩票。已挂单的彩票显示“已挂单”；已截止的项目显示“已截止，不能挂单”。

在`LotteryTicket`合约中，每张彩票都是一个ERC721 NFT，铸造时会在`betDetails`映射中记录该彩票对应的下注信息，包括项目ID、选项ID和下注金额。玩家可以通过`getBetDetails(tokenId)`查询任意彩票的详细信息，从而实现“我的彩票”页面的展示。相关代码如下：

```
mapping(uint256 => BetInfo) public betDetails;
struct BetInfo {
    uint256 projectId;
    uint256 optionId;
    uint256 amount;
}
function getBetDetails(uint256 tokenId) external view returns (
    uint256 projectId,
    uint256 optionId,
    uint256 amount
) {
    BetInfo memory info = betDetails[tokenId];
    return (info.projectId, info.optionId, info.amount);
}
```

前端通过遍历用户钱包中的NFT彩票，结合合约返回的挂单状态和项目截止时间，在“我的彩票”页面动态展示每张彩票的详细信息和可操作状态。相关代码如下：

```
async function fetchTickets() {
    setLoading(true);
    try {
      const { ticket, signer, manager } = await getContracts();
      const address = await signer.getAddress();
      const balance = Number(await ticket.balanceOf(address));

      const results: TicketInfo[] = [];
      for (let i = 0; i < balance; i++) {
        const tokenId = await ticket.tokenOfOwnerByIndex(address, i);
        const [projectId, optionId, amount] = await ticket.getBetDetails(tokenId);

        const listing = await manager.listings(tokenId);
        const isListed = listing.active;

        const project = await manager.projects(projectId);
        const deadline = Number(project.deadline);

        results.push({
          tokenId: Number(tokenId),
          projectId: Number(projectId),
          optionId: Number(optionId),
          amount,
          listed: isListed,
          deadline,
        });
      }
      setTickets(results);
    }
```

#### 4.彩票交易（玩家）

用户可以将彩票挂单出售，设置价格。其他用户可以购买挂单的彩票。已截止的项目不可交易。

合约通过`listTicket`和`buyListedTicket`两个函数实现了彩票的挂单与购买逻辑，保证NFT与ETH的安全交换。相关代码如下：

```
function listTicket(uint256 tokenId, uint256 price) external {
        require(ticket.ownerOf(tokenId) == msg.sender, "Not owner");
        require(price > 0, "Price must be positive");
        listings[tokenId] = Listing(msg.sender, price, true);
    }

    function buyListedTicket(uint256 tokenId) external payable {
        Listing storage l = listings[tokenId];
        require(l.active, "Not listed");
        require(msg.value == l.price, "Incorrect price");

        address seller = l.seller;
        l.active = false;

        ticket.safeTransferFrom(seller, msg.sender, tokenId);
        payable(seller).transfer(msg.value);
    }
```

前端通过`MyTickets.tsx`提供挂单入口，允许用户为自己的彩票设置价格并调用合约`listTicket`；通过`TicketMarket.tsx`展示所有活跃的挂单，卖家可先授权合约转移NFT，买家则可调用`buyListedTicket`并支付ETH完成购买。相关代码如下：

```
async function handleList(tokenId: number) {
      const { manager } = await getContracts();
      const tx = await manager.listTicket(tokenId, ethers.parseEther(price));
      await tx.wait();
      alert(`Token #${tokenId} 挂单成功`);
      fetchTickets();
    }
```

```
async function handleApprove(tokenId: number) {
      const { ticket, manager } = await getContracts();
      const tx = await ticket.approve(manager.target, tokenId);
      await tx.wait();
}

  async function handleBuy(tokenId: number, price: bigint, seller: string) {
    const { manager } = await getContracts();
    const tx = await manager.buyListedTicket(tokenId, { value: price });
    await tx.wait();
}
```

#### 5.修改截止时间（公证人）

公证人可以修改项目截止时间。

只有合约的公证人才能调用该函数。修改前会检查：项目是否已经结算；新的截止时间必须大于当前区块时间。修改成功后，项目的`deadline`字段会被更新为新的时间戳。相关代码如下：

```
function updateDeadline(uint256 projectId, uint256 newDeadline) external onlyOwner {
        Project storage p = projects[projectId];
        require(!p.settled, "Project already settled");
        require(newDeadline > block.timestamp, "Deadline must be in the future");
        p.deadline = newDeadline;
    }
```

前端在`NotaryPage.tsx`提供输入框和按钮，调用该函数更新链上数据，并在成功后刷新页面展示。相关代码如下：

```
async function handleUpdateDeadline() {
    if (!isOwner()) return alert("当前钱包不是合约 owner");
    if (!updateId || !newDeadline) return alert("请填写完整信息");

    const newTimestamp = Math.floor(new Date(newDeadline).getTime() / 1000);
    const { manager } = await getContracts();
    const tx = await manager.updateDeadline(Number(updateId), newTimestamp);
    await tx.wait();
    alert("截止时间修改成功");
    setUpdateId(""); setNewDeadline(""); fetchProjects();
  }
```

#### 6.项目结算（公证人）

公证人可以在截止后结算项目，公布获胜选项并分配奖金。

只有公证人可以调用，结算前检查：项目是否已结算；当前时间是否超过截止时间。设置项目为已结算，并记录获胜选项。统计所有获胜者数量，若无人中奖则直接结束。计算每位获胜者的奖金（奖池 ÷ 获胜者数），并逐一转账ETH给获胜者，同时调用`EasyToken.faucet`发放代币奖励。通过事件`SettlementAttempt`、`SettlementSuccess`、`SettlementFailed`记录结算过程。相关代码如下：

```
function settleProject(uint256 projectId, uint256 winningOption) external onlyOwner {
        emit SettlementAttempt(projectId, msg.sender);

        Project storage p = projects[projectId];

        if (p.settled) {
            emit SettlementFailed(projectId, "Already settled");
            revert("Already settled");
        }

        if (block.timestamp < p.deadline) {
            emit SettlementFailed(projectId, "Too early to settle");
            revert("Too early to settle");
        }

        p.settled = true;
        p.winningOption = winningOption;

        uint256 winnerCount = getWinnerCount(projectId, winningOption);
        if (winnerCount == 0) {
            emit SettlementFailed(projectId, "No winning bets");
            return;
        }

        uint256 rewardPerWinner = p.totalPool / winnerCount;

        for (uint256 i = 0; i < ticket.totalSupply(); i++) {
            uint256 tokenId = ticket.tokenByIndex(i);
            (uint256 pid, uint256 optionId, ) = ticket.betDetails(tokenId);
            if (pid != projectId || optionId != winningOption) continue;

            address winner = ticket.ownerOf(tokenId);
            (bool success, ) = payable(winner).call{value: rewardPerWinner}("");
            require(success, "Reward transfer failed");

            token.faucet(winner, 100 * 10 ** token.decimals());
        }

        emit SettlementSuccess(projectId, winningOption);
    }function settleProject(uint256 projectId, uint256 winningOption) external onlyOwner {
        emit SettlementAttempt(projectId, msg.sender);

        Project storage p = projects[projectId];

        if (p.settled) {
            emit SettlementFailed(projectId, "Already settled");
            revert("Already settled");
        }

        if (block.timestamp < p.deadline) {
            emit SettlementFailed(projectId, "Too early to settle");
            revert("Too early to settle");
        }

        p.settled = true;
        p.winningOption = winningOption;

        uint256 winnerCount = getWinnerCount(projectId, winningOption);
        if (winnerCount == 0) {
            emit SettlementFailed(projectId, "No winning bets");
            return;
        }

        uint256 rewardPerWinner = p.totalPool / winnerCount;

        for (uint256 i = 0; i < ticket.totalSupply(); i++) {
            uint256 tokenId = ticket.tokenByIndex(i);
            (uint256 pid, uint256 optionId, ) = ticket.betDetails(tokenId);
            if (pid != projectId || optionId != winningOption) continue;

            address winner = ticket.ownerOf(tokenId);
            (bool success, ) = payable(winner).call{value: rewardPerWinner}("");
            require(success, "Reward transfer failed");

            token.faucet(winner, 100 * 10 ** token.decimals());
        }

        emit SettlementSuccess(projectId, winningOption);
    }
```

在`NotaryPage.tsx`页面，公证人输入项目ID和获胜选项ID，点击“结算项目”按钮。前端会调用合约的`settleProject`方法，触发链上结算逻辑。交易成功后，前端提示“项目结算成功”，并刷新项目列表以显示最新状态（已结算、获胜选项）。同时通过`isOwner()`校验，确保只有公证人能执行结算操作。相关代码如下：

```
async function handleSettleProject() {
    if (!isOwner()) return alert("当前钱包不是合约 owner");
    if (!settleProjectId || !winningOptionId) return alert("请填写完整信息");

    setSettling(true);
    try {
      const { manager } = await getContracts();
      const tx = await manager.settleProject(Number(settleProjectId), Number(winningOptionId));
      await tx.wait();
      alert("项目结算成功");
      setSettleProjectId(""); setWinningOptionId(""); fetchProjects();
    } catch {
      alert("结算失败");
    } finally {
      setSettling(false);
    }
  }
```

## 3 项目运行截图

![image-20251106011259656](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011259656.png)

![image-20251106011312478](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011312478.png)

公证人界面如上。

![image-20251106011353363](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011353363.png)

![image-20251106011401002](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011401002.png)

![image-20251106011407602](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011407602.png)

玩家界面如上。

![image-20251106011543228](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011543228.png)

![image-20251106011556251](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011556251.png)

![image-20251106011612431](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011612431.png)

项目创建如上。

![image-20251106011629092](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011629092.png)

![image-20251106011654055](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011654055.png)

下注过程如上。

![image-20251106011712775](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011712775.png)

![image-20251106011726645](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011726645.png)

![image-20251106011736429](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011736429.png)

![image-20251106011746794](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011746794.png)

挂单过程如上。

![image-20251106011809453](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011809453.png)

![image-20251106011821117](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011821117.png)

![image-20251106011829961](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011829961.png)

购买过程如上。

![image-20251106011914418](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011914418.png)

![image-20251106011927978](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011927978.png)

![image-20251106011944414](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106011944414.png)

项目截止时间修改如上。

![image-20251106012748474](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106012748474.png)

![image-20251106012901524](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106012901524.png)

![image-20251106012922092](C:\Users\K\AppData\Roaming\Typora\typora-user-images\image-20251106012922092.png)

项目结算如上。

## 4 参考内容

课程的参考Demo：[DEMOs](https://github.com/LBruyne/blockchain-course-demos)

快速实现 ERC721 和 ERC20：[模版](https://wizard.openzeppelin.com/#erc20)

如何实现ETH和ERC20的兑换？ [参考讲解](https://www.wtf.academy/en/docs/solidity-103/DEX/)