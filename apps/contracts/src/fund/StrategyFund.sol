// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {BasketShares} from "../basket/BasketShares.sol";
import {IERC20Minimal} from "../interfaces/IERC20Minimal.sol";
import {SafeToken} from "../libraries/SafeToken.sol";
import {StrategyVault} from "../vault/StrategyVault.sol";

/// @notice A strategy anyone can invest in. The money is pooled in one `StrategyVault` this contract owns, and each person holds shares of it. A
/// basket needs none of this: it already takes anyone's money.
/// @dev The vault's rules and ceilings hold as they do for one person, so its budget is the most the whole fund can be made up to. Leaving pays a
/// part of everything the vault holds, in kind: it needs no price and no one's OK. The manager chooses who trades, so investors trust that choice as
/// far as the vault's rules do not limit it. The manager may name a reactive contract to run the vault's rules; it can do nothing the rules do not
/// already allow. UNAUDITED: a deposit is priced at the pools' prices now, which the vault only trusts
/// to within about 2% of their average, so someone moving a price can gain up to that from the others.
contract StrategyFund is BasketShares {
    using SafeToken for IERC20Minimal;

    uint256 public constant MIN_DEPOSIT = 1e6;
    /// @dev Kept by no one from the first deposit, so the share count can never be made small enough for rounding to take a later deposit
    uint256 public constant LOCKED_SHARES = 1e3;
    address private constant NO_ONE = address(0xdead);

    IERC20Minimal public immutable usdc;
    StrategyVault public immutable vault;
    address public immutable manager;

    event Invested(address indexed person, uint256 amount, uint256 shares);
    event Left(address indexed person, uint256 shares);

    error NotTheManager();
    error NeedsNoApproval();
    error DepositTooSmall();
    error TooFewShares(uint256 shares, uint256 least);
    error NoValue();
    error NoShares();

    /// @param rules Fixed for the life of the fund. Trades cannot wait for an approval: there is no one person whose OK it would be.
    /// @param manager_ Who runs the fund. First, so that a factory can check it is the one asking
    constructor(
        address manager_,
        string memory name_,
        string memory symbol_,
        address callbackSender,
        address usdc_,
        address executor,
        StrategyVault.Rules memory rules,
        StrategyVault.StockSetup[] memory setups,
        StrategyVault.MoreRules memory more
    ) {
        if (rules.approvalRequired) revert NeedsNoApproval();
        _setNameAndSymbol(name_, symbol_);
        manager = manager_;
        usdc = IERC20Minimal(usdc_);
        vault = new StrategyVault(address(this), callbackSender, usdc_, executor, rules, setups, more);
    }

    /// @notice Puts USDC in for shares at what the vault is worth now
    /// @param leastShares The fewest shares to accept, so a price that has moved since it was read cannot take more than expected
    function invest(uint256 amount, uint256 leastShares) external nonReentrant returns (uint256 shares) {
        if (amount < MIN_DEPOSIT) revert DepositTooSmall();
        shares = _sharesFor(amount);
        if (shares == 0 || shares < leastShares) revert TooFewShares(shares, leastShares);

        _mint(msg.sender, shares);
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        usdc.safeApprove(address(vault), amount);
        vault.depositInProportion(amount);
        emit Invested(msg.sender, amount, shares);
    }

    /// @notice Gives shares back for that part of the vault's USDC and stocks
    function leave(uint256 shares) external nonReentrant {
        if (shares == 0) revert NoShares();
        uint256 supply = totalSupply;
        _burn(msg.sender, shares);
        vault.withdrawPart(shares, supply, msg.sender);
        emit Left(msg.sender, shares);
    }

    function setExecutor(address executor) external {
        if (msg.sender != manager) revert NotTheManager();
        vault.setExecutor(executor);
    }

    /// @notice Names the reactive contract that runs the vault's rules: see `StrategyVault.setReactive`
    function setReactive(address reactive) external {
        if (msg.sender != manager) revert NotTheManager();
        vault.setReactive(reactive);
    }

    /// @dev The first deposit makes one share for each unit of USDC, less the ones locked
    function _sharesFor(uint256 amount) private returns (uint256) {
        if (totalSupply == 0) {
            _mint(NO_ONE, LOCKED_SHARES);
            return amount - LOCKED_SHARES;
        }
        uint256 value = vault.totalValue();
        if (value == 0) revert NoValue();
        return (amount * totalSupply) / value;
    }
}
