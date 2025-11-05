import { ethers } from "ethers";
import EasyTokenABI from "../abis/EasyToken.json";
import LotteryManagerABI from "../abis/LotteryManager.json";
import LotteryTicketABI from "../abis/LotteryTicket.json";

declare global {
  interface Window {
    ethereum?: any;
  }
}

const EasyTokenAddress = "0x9B39e8B0e16b9df63D4FC16e3E8D54E77E4d014e";
const LotteryManagerAddress = "0x4429c6cb05B46f8D63eF9A399799917d59C8512b";
const LotteryTicketAddress = "0xcEfCB1038b06165380d3DdEa8634C3A64395f47C";

export async function getContracts() {
  if (!window.ethereum) {
    throw new Error("请连接钱包：window.ethereum 未定义");
  }

  const provider = new ethers.BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();

  const token = new ethers.Contract(EasyTokenAddress, EasyTokenABI.abi, signer);
  const manager = new ethers.Contract(LotteryManagerAddress, LotteryManagerABI.abi, signer);
  const ticket = new ethers.Contract(LotteryTicketAddress, LotteryTicketABI.abi, signer);

  return { token, manager, ticket, signer };
}
