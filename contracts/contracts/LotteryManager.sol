// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./LotteryTicket.sol";
import "./EasyToken.sol";

contract LotteryManager {
    struct Project {
        uint256 id;
        string name;
        string[] options;
        uint256 deadline;
        bool settled;
        uint256 winningOption;
        uint256 totalPool;
        uint256 maxAmount;
        uint256 maxTickets;
    }

    struct Listing {
        address seller;
        uint256 price;
        bool active;
    }

    uint256 public nextProjectId;
    mapping(uint256 => Project) public projects;
    mapping(uint256 => Listing) public listings;

    address public owner;
    LotteryTicket public ticket;
    EasyToken public token;

    event SettlementAttempt(uint256 indexed projectId, address indexed caller);
    event SettlementSuccess(uint256 indexed projectId, uint256 winningOption);
    event SettlementFailed(uint256 indexed projectId, string reason);

    constructor(address _ticket, address _token) {
        owner = msg.sender;
        ticket = LotteryTicket(_ticket);
        token = EasyToken(_token);
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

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

    function updateDeadline(uint256 projectId, uint256 newDeadline) external onlyOwner {
        Project storage p = projects[projectId];
        require(!p.settled, "Project already settled");
        require(newDeadline > block.timestamp, "Deadline must be in the future");
        p.deadline = newDeadline;
    }

    function placeBet(uint256 projectId, uint256 optionId) external payable {
        Project storage p = projects[projectId];
        require(block.timestamp < p.deadline, "Deadline passed");
        require(msg.value > 0, "No ETH sent");

        (bool success, ) = payable(owner).call{value: msg.value}("");
        require(success, "Transfer to owner failed");

        ticket.mint(msg.sender, projectId, optionId, msg.value);
    }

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
    }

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

    function getWinnerCount(uint256 projectId, uint256 winningOption) internal view returns (uint256 count) {
        for (uint256 i = 0; i < ticket.totalSupply(); i++) {
            uint256 tokenId = ticket.tokenByIndex(i);
            (uint256 pid, uint256 optionId, ) = ticket.betDetails(tokenId);
            if (pid == projectId && optionId == winningOption) {
                count++;
            }
        }
    }

    function getAllProjects() external view returns (
        uint256[] memory ids,
        string[] memory names,
        string[][] memory options,
        uint256[] memory deadlines,
        bool[] memory settledFlags,
        uint256[] memory winningOptions,
        uint256[] memory totalPools,
        uint256[] memory maxAmounts,
        uint256[] memory maxTickets
    ) {
        uint256 count = nextProjectId;
        ids = new uint256[](count);
        names = new string[](count);
        options = new string[][](count);
        deadlines = new uint256[](count);
        settledFlags = new bool[](count);
        winningOptions = new uint256[](count);
        totalPools = new uint256[](count);
        maxAmounts = new uint256[](count);
        maxTickets = new uint256[](count);

        for (uint256 i = 0; i < count; i++) {
            Project storage p = projects[i];
            ids[i] = p.id;
            names[i] = p.name;
            options[i] = p.options;
            deadlines[i] = p.deadline;
            settledFlags[i] = p.settled;
            winningOptions[i] = p.winningOption;
            totalPools[i] = p.totalPool;
            maxAmounts[i] = p.maxAmount;
            maxTickets[i] = p.maxTickets;
        }
    }
}
