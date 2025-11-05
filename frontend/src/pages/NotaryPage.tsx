import React, { useState, useEffect } from "react";
import WalletConnect from "../components/WalletConnect";
import { getContracts } from "../utils/contracts";
import { ethers } from "ethers";
import "./NotaryPage.css";

export default function NotaryPage() {
  const [name, setName] = useState("");
  const [options, setOptions] = useState("");
  const [deadline, setDeadline] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [maxTickets, setMaxTickets] = useState("");
  const [creating, setCreating] = useState(false);

  const [updateId, setUpdateId] = useState("");
  const [newDeadline, setNewDeadline] = useState("");
  const [updating, setUpdating] = useState(false);

  const [settleProjectId, setSettleProjectId] = useState("");
  const [winningOptionId, setWinningOptionId] = useState("");
  const [settling, setSettling] = useState(false);

  const [projects, setProjects] = useState<any[]>([]);

  const [ownerAddress, setOwnerAddress] = useState<string>("");
  const [currentAddress, setCurrentAddress] = useState<string>("");

  useEffect(() => {
    fetchOwnerAndWallet();
    fetchProjects();
  }, []);

  async function fetchOwnerAndWallet() {
    try {
      const { manager, signer } = await getContracts();
      const owner = await manager.owner();
      const address = await signer.getAddress();
      setOwnerAddress(owner.toLowerCase());
      setCurrentAddress(address.toLowerCase());
    } catch (err) {
      console.error("获取 owner 地址失败", err);
    }
  }

  function isOwner() {
    return ownerAddress && currentAddress && ownerAddress === currentAddress;
  }

  async function fetchProjects() {
    try {
      const { manager } = await getContracts();
      const result = await manager.getAllProjects();
      const count = result.ids.length;

      const list = [];
      for (let i = 0; i < count; i++) {
        list.push({
          id: Number(result.ids[i]),
          name: result.names[i],
          deadline: new Date(Number(result.deadlines[i]) * 1000),
          settled: result.settledFlags[i],
          winningOption: Number(result.winningOptions[i]),
        });
      }
      setProjects(list);
    } catch (err) {
      console.error("获取项目失败", err);
    }
  }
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

  async function handleUpdateDeadline() {
    if (!isOwner()) return alert("当前钱包不是合约 owner");
    if (!updateId || !newDeadline) return alert("请填写完整信息");

    const newTimestamp = Math.floor(new Date(newDeadline).getTime() / 1000);
    setUpdating(true);
    try {
      const { manager } = await getContracts();
      const tx = await manager.updateDeadline(Number(updateId), newTimestamp);
      await tx.wait();
      alert("截止时间修改成功");
      setUpdateId(""); setNewDeadline(""); fetchProjects();
    } catch {
      alert("修改失败");
    } finally {
      setUpdating(false);
    }
  }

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

  return (
    <div className="notary-page">
      <h1 className="page-title">EasyBet 公证人页面</h1>
      <WalletConnect />

      <div className="card">
        <h2>所有项目列表</h2>
        {projects.length === 0 ? (
          <p>暂无项目</p>
        ) : (
          <table className="project-table">
            <thead>
              <tr><th>ID</th><th>名称</th><th>截止时间</th><th>状态</th><th>获胜选项</th></tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id}>
                  <td>{p.id}</td>
                  <td>{p.name}</td>
                  <td>{p.deadline.toLocaleString()}</td>
                  <td>{p.settled ? "已结算" : "未结算"}</td>
                  <td>{p.settled ? p.winningOption : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h2>创建新项目</h2>
        <input className="input" placeholder="项目名称" value={name} onChange={(e) => setName(e.target.value)} />
        <input className="input" placeholder="选项列表（英文逗号分隔）" value={options} onChange={(e) => setOptions(e.target.value)} />
        <input className="input" type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        <input className="input" type="number" placeholder="总金额（ETH）" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} />
        <input className="input" type="number" placeholder="总份额（彩票张数）" value={maxTickets} onChange={(e) => setMaxTickets(e.target.value)} />
        <button className="button" onClick={handleCreateProject} disabled={creating}>
          {creating ? "创建中…" : "创建项目"}
        </button>
      </div>

      <div className="card">
        <h2>修改项目截止时间</h2>
        <input className="input" type="number" placeholder="项目 ID" value={updateId} onChange={(e) => setUpdateId(e.target.value)} />
        <input className="input" type="datetime-local" value={newDeadline} onChange={(e) => setNewDeadline(e.target.value)} />
        <button className="button" onClick={handleUpdateDeadline} disabled={updating}>
          {updating ? "修改中…" : "修改截止时间"}
        </button>
      </div>

      <div className="card">
        <h2>项目结算</h2>
        <input className="input" type="number" placeholder="项目 ID" value={settleProjectId} onChange={(e) => setSettleProjectId(e.target.value)} />
        <input className="input" type="number" placeholder="获胜选项 ID" value={winningOptionId} onChange={(e) => setWinningOptionId(e.target.value)} />
        <button className="button" onClick={handleSettleProject} disabled={settling}>
          {settling ? "结算中…" : "结算项目"}
        </button>
      </div>
    </div>
  );
}
