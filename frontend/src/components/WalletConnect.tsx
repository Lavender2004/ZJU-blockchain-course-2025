// src/components/WalletConnect.tsx
import React, { useEffect, useState } from "react";
import "../pages/PlayerPage.css";

export default function WalletConnect() {
  const [address, setAddress] = useState<string | null>(null);

  useEffect(() => {
    checkConnection();
    window.ethereum?.on("accountsChanged", (accounts: string[]) => {
      setAddress(accounts[0] || null);
    });
  }, []);

  async function checkConnection() {
    if (!window.ethereum) {
      alert("请先安装 MetaMask 或启用钱包扩展");
      return;
    }

    try {
      const accounts = await window.ethereum.request({ method: "eth_accounts" });
      setAddress(accounts[0] || null);
    } catch (err) {
      console.error("获取钱包信息失败", err);
    }
  }

  async function connectWallet() {
    if (!window.ethereum) {
      alert("请先安装 MetaMask 或启用钱包扩展");
      return;
    }

    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
      setAddress(accounts[0]);
    } catch (err) {
      console.error("钱包连接失败", err);
      alert("连接失败，请检查钱包设置");
    }
  }

  return (
    <div className="card" style={{ textAlign: "center" }}>
      {address ? (
        <div>
          <p style={{ marginBottom: "8px", fontWeight: "bold", color: "#16a34a" }}>
            已连接
          </p>
          <code
            style={{
              display: "inline-block",
              padding: "6px 12px",
              background: "#f3f4f6",
              borderRadius: "8px",
              fontSize: "0.9rem",
            }}
          >
            {address}
          </code>
        </div>
      ) : (
        <button
          onClick={connectWallet}
          style={{
            padding: "10px 20px",
            borderRadius: "8px",
            border: "none",
            background: "#2563eb",
            color: "#fff",
            fontSize: "1rem",
            cursor: "pointer",
            transition: "background 0.2s ease",
          }}
          onMouseOver={(e) => (e.currentTarget.style.background = "#1d4ed8")}
          onMouseOut={(e) => (e.currentTarget.style.background = "#2563eb")}
        >
          连接钱包
        </button>
      )}
    </div>
  );
}
