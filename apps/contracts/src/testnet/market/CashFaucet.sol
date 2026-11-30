// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

interface ICash {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
}

/// @notice Hands out test USDC on a test network, so a strategy has cash to buy test stocks with. `TestUSDC` can only be minted by the account that
/// deployed it, so this faucet cannot mint: it gives out what it holds, and the owner fills it up (mint to its address). Each account may claim once a
/// day. It refuses to exist on Base mainnet (or Ethereum), where a faucet would mean nothing and confuse people.
contract CashFaucet {
    event Claimed(address indexed account, uint256 amount, uint256 at);
    event AmountChanged(uint256 amountPerClaim);

    uint256 public constant COOLDOWN = 1 days;
    uint256 private constant ETHEREUM = 1;
    uint256 private constant BASE = 8453;

    ICash public immutable cash;
    address public immutable owner;
    /// @notice What one claim gives, in the cash's smallest unit (6 decimals)
    uint256 public amountPerClaim;
    /// @notice When an account last claimed; 0 when it never has
    mapping(address account => uint256) public lastClaim;

    error TestNetworksOnly();
    error ComeBackLater(uint256 at);
    error OutOfCash();
    error TransferFailed();
    error OwnerOnly();

    constructor(ICash cash_, uint256 amountPerClaim_) {
        if (block.chainid == BASE || block.chainid == ETHEREUM) revert TestNetworksOnly();
        cash = cash_;
        owner = msg.sender;
        amountPerClaim = amountPerClaim_;
    }

    /// @notice When an account may claim again (now, if it can)
    function nextClaim(address account) public view returns (uint256) {
        uint256 last = lastClaim[account];
        // forge-lint: disable-next-line(block-timestamp)
        return last == 0 ? block.timestamp : _max(block.timestamp, last + COOLDOWN);
    }

    /// @notice What the faucet has left to give
    function remaining() external view returns (uint256) {
        return cash.balanceOf(address(this));
    }

    /// @notice Gives the caller an amount of cash, once a day
    function claim() external {
        uint256 at = nextClaim(msg.sender);
        // A day's cooldown is what the time is for here, and a validator nudging it by seconds changes nothing
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp < at) revert ComeBackLater(at);
        if (cash.balanceOf(address(this)) < amountPerClaim) revert OutOfCash();

        // Recorded before the cash moves, as with any call out
        lastClaim[msg.sender] = block.timestamp;
        if (!cash.transfer(msg.sender, amountPerClaim)) revert TransferFailed();
        emit Claimed(msg.sender, amountPerClaim, block.timestamp);
    }

    function setAmountPerClaim(uint256 amount) external {
        if (msg.sender != owner) revert OwnerOnly();
        amountPerClaim = amount;
        emit AmountChanged(amount);
    }

    function _max(uint256 a, uint256 b) private pure returns (uint256) {
        return a > b ? a : b;
    }
}
