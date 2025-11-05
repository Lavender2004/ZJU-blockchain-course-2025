import React, { useEffect, useState } from "react";
import { getContracts } from "../utils/contracts";
import { ethers } from "ethers";
import "./TicketMarket.css";

interface ListingInfo {
  tokenId: number;
  seller: string;
  price: bigint;
  projectId: number;
  optionId: number;
  approved: boolean;
  deadline: number;
}

export default function TicketMarket() {
  const [listings, setListings] = useState<ListingInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentAddress, setCurrentAddress] = useState("");

  useEffect(() => {
    fetchListings();
    getCurrentAddress();
  }, []);

  async function getCurrentAddress() {
    try {
      const { signer } = await getContracts();
      setCurrentAddress((await signer.getAddress()).toLowerCase());
    } catch (err) {
      console.error("无法获取当前地址", err);
    }
  }

  async function fetchListings() {
    setLoading(true);
    try {
      const { manager, ticket } = await getContracts();
      const total = Number(await ticket.totalSupply());
      const results: ListingInfo[] = [];

      for (let i = 0; i < total; i++) {
        const tokenId = await ticket.tokenByIndex(i);
        const listing = await manager.listings(tokenId);
        if (!listing.active) continue;

        const [projectId, optionId] = await ticket.getBetDetails(tokenId);

        const project = await manager.projects(projectId);
        const deadline = Number(project.deadline);

        const approvedAddress = String(await ticket.getApproved(tokenId)).toLowerCase();
        const approved = approvedAddress === String(manager.target).toLowerCase();

        results.push({
          tokenId: Number(tokenId),
          seller: listing.seller,
          price: listing.price,
          projectId: Number(projectId),
          optionId: Number(optionId),
          approved,
          deadline,
        });
      }

      setListings(results);
    } catch (err) {
      console.error("获取挂单失败", err);
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove(tokenId: number) {
    setLoading(true);
    try {
      const { ticket, manager } = await getContracts();
      const tx = await ticket.approve(manager.target, tokenId);
      await tx.wait();
      alert(`授权成功 Token #${tokenId}`);
      await fetchListings();
    } catch (err: any) {
      console.error("授权失败", err);
      alert("授权失败：" + (err?.reason || err?.message || "未知错误"));
    } finally {
      setLoading(false);
    }
  }

  async function handleBuy(tokenId: number, price: bigint, seller: string) {
    if (currentAddress === seller.toLowerCase()) {
      alert("不能购买自己挂出的票");
      return;
    }

    setLoading(true);
    try {
      const { manager } = await getContracts();
      const tx = await manager.buyListedTicket(tokenId, { value: price });
      await tx.wait();
      alert(`成功购买 Token #${tokenId}`);
      await fetchListings();
    } catch (err: any) {
      console.error("购买失败", err);
      alert("购买失败：" + (err?.reason || err?.message || "未知错误"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="market-page">
      {loading ? (
        <p className="loading-text">加载中...</p>
      ) : listings.length === 0 ? (
        <p className="empty-text">暂无挂单彩票</p>
      ) : (
        <div className="market-list">
          {listings.map((l) => {
            const expired = l.deadline <= Math.floor(Date.now() / 1000);
            return (
              <div key={l.tokenId} className="market-card">
                <h3>Token #{l.tokenId}</h3>
                <p>项目 ID：{l.projectId}</p>
                <p>选项 ID：{l.optionId}</p>
                <p>卖家地址：{l.seller}</p>
                <p>售价：{ethers.formatEther(l.price)} ETH</p>

                {expired ? (
                  <p className="expired-text">已截止，不能交易</p>
                ) : currentAddress === l.seller.toLowerCase() ? (
                  !l.approved ? (
                    <button
                      className="action-button"
                      onClick={() => handleApprove(l.tokenId)}
                      disabled={loading}
                    >
                      {loading ? "授权中…" : "授权合约转移"}
                    </button>
                  ) : (
                    <span className="approved-text">已授权</span>
                  )
                ) : (
                  <button
                    className="action-button"
                    onClick={() => handleBuy(l.tokenId, l.price, l.seller)}
                    disabled={loading}
                  >
                    {loading ? "购买中…" : "购买"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
