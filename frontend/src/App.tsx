import React, { useEffect, useState } from "react";
import { BrowserRouter as Router, Routes, Route, useNavigate } from "react-router-dom";
import { ethers } from "ethers";
import { NOTARY_ADDRESS } from "./constants/notary";
import WalletConnect from "./components/WalletConnect";
import NotaryPage from "./pages/NotaryPage";
import PlayerPage from "./pages/PlayerPage";

function AppRouter() {
  const [currentAddress, setCurrentAddress] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    async function checkWallet() {
      if (!window.ethereum) return;

      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();
      setCurrentAddress(address);

      const isNotary = address.toLowerCase() === NOTARY_ADDRESS.toLowerCase();
      navigate(isNotary ? "/notary" : "/player");
    }

    checkWallet();
  }, []);

  return (
    <Routes>
      <Route path="/notary" element={<NotaryPage />} />
      <Route path="/player" element={<PlayerPage />} />
      <Route path="*" element={<WalletConnect />} />
    </Routes>
  );
}

export default function App() {
  return (
    <Router>
      <AppRouter />
    </Router>
  );
}
