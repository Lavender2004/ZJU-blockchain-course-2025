import React, { useEffect, useState } from "react";
import { getContracts } from "../utils/contracts";
import { ethers } from "ethers";
import "./MyTickets.css";

interface TicketInfo {
  tokenId: number;
  projectId: number;
  optionId: number;
  amount: bigint;
  listed: boolean;
  deadline: number;
}

export default function MyTickets() {
  const [tickets, setTickets] = useState<TicketInfo[]>([]);
  const [listingPrice, setListingPrice] = useState<{ [key: number]: string }>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchTickets();
  }, []);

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
    } catch (err) {
      console.error("获取彩票失败", err);
    } finally {
      setLoading(false);
    }
  }

  async function handleList(tokenId: number) {
    const price = listingPrice[tokenId];
    if (!price || isNaN(Number(price)) || Number(price) <= 0) {
      alert("请输入有效的价格");
      return;
    }

    setLoading(true);
    try {
      const { manager } = await getContracts();
      const tx = await manager.listTicket(tokenId, ethers.parseEther(price));
      await tx.wait();
      alert(`Token #${tokenId} 挂单成功`);
      fetchTickets();
    } catch (err) {
      console.error("挂单失败", err);
      alert("挂单失败，请检查钱包连接或合约状态");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="tickets-page">
      {loading ? (
        <p className="loading-text">加载中...</p>
      ) : tickets.length === 0 ? (
        <p className="empty-text">你还没有彩票</p>
      ) : (
        <div className="ticket-list">
          {tickets.map((t) => {
            const expired = t.deadline <= Math.floor(Date.now() / 1000);
            return (
              <div key={t.tokenId} className="ticket-card">
                <h3>Token #{t.tokenId}</h3>
                <p>项目 ID：{t.projectId}</p>
                <p>选项 ID：{t.optionId}</p>
                <p>下注金额：{ethers.formatEther(t.amount)} ETH</p>

                {expired ? (
                  <p className="expired-text">已截止，不能挂单</p>
                ) : t.listed ? (
                  <p className="listed-text">已挂单</p>
                ) : (
                  <div className="ticket-actions">
                    <input
                      type="number"
                      placeholder="出售价格（ETH）"
                      value={listingPrice[t.tokenId] || ""}
                      onChange={(e) =>
                        setListingPrice((prev) => ({
                          ...prev,
                          [t.tokenId]: e.target.value,
                        }))
                      }
                      className="price-input"
                    />
                    <button
                      className="list-button"
                      onClick={() => handleList(t.tokenId)}
                      disabled={loading}
                    >
                      {loading ? "挂单中…" : "挂单出售"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
