// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract LotteryTicket is ERC721Enumerable, Ownable {
    uint256 public nextTokenId;
    mapping(uint256 => BetInfo) public betDetails;

    struct BetInfo {
        uint256 projectId;
        uint256 optionId;
        uint256 amount;
    }

    constructor(address initialOwner) ERC721("LotteryTicket", "LTK") Ownable(initialOwner) {}

    function mint(address to, uint256 projectId, uint256 optionId, uint256 amount) external onlyOwner {
        uint256 tokenId = nextTokenId++;
        _safeMint(to, tokenId);
        betDetails[tokenId] = BetInfo(projectId, optionId, amount);
    }

    function getBetDetails(uint256 tokenId) external view returns (
    uint256 projectId,
    uint256 optionId,
    uint256 amount
) {
    BetInfo memory info = betDetails[tokenId];
    return (info.projectId, info.optionId, info.amount);
}
}
