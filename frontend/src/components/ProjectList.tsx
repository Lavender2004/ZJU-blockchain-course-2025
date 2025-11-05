import React, { useEffect, useState } from "react";
import { getContracts } from "../utils/contracts";
import { ethers } from "ethers";
import "./ProjectList.css"; // 新增样式文件

interface Project {
  id: number;
  name: string;
  options: string[];
  deadline: number;
  settled: boolean;
  winningOption: number;
  totalPool: bigint;
}

export default function ProjectList() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedOption, setSelectedOption] = useState<{ [key: number]: number }>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function fetchProjects() {
      const { manager } = await getContracts();
      const [ids, names, options, deadlines, settledFlags, winningOptions, totalPools] =
        await manager.getAllProjects();

      const parsed: Project[] = ids.map((id: any, i: number) => ({
        id: Number(id),
        name: names[i],
        options: options[i],
        deadline: Number(deadlines[i]),
        settled: settledFlags[i],
        winningOption: Number(winningOptions[i]),
        totalPool: totalPools[i],
      }));

      setProjects(parsed);
    }

    fetchProjects();
  }, []);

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

  // 👉 分组：未截止/未结算 vs 已截止/已结算
  const now = Math.floor(Date.now() / 1000);
  const activeProjects = projects.filter((p) => !p.settled && p.deadline > now);
  const finishedProjects = projects.filter((p) => p.settled || p.deadline <= now);

  return (
    <div className="project-page">

      {activeProjects.length === 0 && finishedProjects.length === 0 ? (
        <p className="empty-text">暂无项目</p>
      ) : (
        <>
          {/* 未截止项目 */}
          {activeProjects.length > 0 && (
            <div className="project-list">
              <h3>进行中</h3>
              {activeProjects.map((project) => (
                <div key={project.id} className="project-card">
                  <h3>{project.name}</h3>
                  <p>奖池总额：{ethers.formatEther(project.totalPool)} ETH</p>
                  <p>截止时间：{new Date(project.deadline * 1000).toLocaleString()}</p>
                  <div className="options">
                    {project.options.map((opt: string, idx: number) => (
                      <label key={idx} className="option-label">
                        <input
                          type="radio"
                          name={`project-${project.id}`}
                          value={idx}
                          checked={selectedOption[project.id] === idx}
                          onChange={() =>
                            setSelectedOption((prev) => ({ ...prev, [project.id]: idx }))
                          }
                        />
                        {opt}
                      </label>
                    ))}
                    <button
                      className="bet-button"
                      onClick={() => handleBet(project.id)}
                      disabled={loading}
                    >
                      {loading ? "下注中…" : "下注"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 已截止/已结算项目 */}
          {finishedProjects.length > 0 && (
            <div className="project-list">
              <h3>已截止</h3>
              {finishedProjects.map((project) => (
                <div key={project.id} className="project-card">
                  <h3>{project.name}</h3>
                  <p>奖池总额：{ethers.formatEther(project.totalPool)} ETH</p>
                  <p>截止时间：{new Date(project.deadline * 1000).toLocaleString()}</p>
                  {project.settled ? (
                    <p className="settled">已结算，获胜选项：{project.options[project.winningOption]}</p>
                  ) : (
                    <p className="expired">已截止，等待结算</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}