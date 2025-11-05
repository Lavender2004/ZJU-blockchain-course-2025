// src/pages/PlayerPage.tsx
import React from "react";
import WalletConnect from "../components/WalletConnect";
import ProjectList from "../components/ProjectList";
import MyTickets from "../components/MyTickets";
import TicketMarket from "../components/TicketMarket";

import "./PlayerPage.css";

export default function PlayerPage() {
  return (
    <div className="player-page">
      <header className="page-header">
        <h1>玩家中心</h1>
        <WalletConnect />
      </header>

      <main className="page-content">
        <section className="card">
          <h2>竞猜项目</h2>
          <ProjectList />
        </section>

        <section className="card">
          <h2>我的彩票</h2>
          <MyTickets />
        </section>

        <section className="card">
          <h2>彩票交易市场</h2>
          <TicketMarket />
        </section>
      </main>
    </div>
  );
}
