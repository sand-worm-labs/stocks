// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Basket} from "./Basket.sol";
import {Clones} from "../libraries/Clones.sol";
import {StockRegistry} from "../registry/StockRegistry.sol";
import {BasketSettings} from "./BasketTypes.sol";

/// @notice Where anyone makes a basket of their own: pick the stocks and a way to weight them, and get one token for the lot. Money put into the basket is
/// turned into those stocks by its rounds, and a share is a claim on every one of them.
/// @dev All the baskets trade through the same `StockRegistry`, so a stock can only be in a basket if the registry's curator has listed it, in its own
/// pool and router. The person who makes a basket is its curator, and its keeper unless they name another.
/// A basket is a clone of one shared `Basket`, so making one costs a few thousand gas and not the 22 KB of the contract, and `Basket` may grow
/// without this contract, which only has to carry the clone, ever coming near the size limit.
contract BasketFactory {
    StockRegistry public immutable registry;
    /// @notice The one copy of the basket every basket is a clone of. It is locked, and only ever read.
    address public immutable implementation;
    address[] private baskets;
    mapping(address creator => address[]) private madeBy;
    /// @notice Whether this factory made an address: what lets anything that takes a basket trust that it is one, and not something dressed as one
    mapping(address => bool) public isBasket;

    event BasketCreated(
        address indexed basket,
        address indexed curator,
        address indexed keeper,
        string name,
        string symbol,
        bytes32 ref
    );

    error NoStocks();

    constructor(StockRegistry registry_) {
        registry = registry_;
        implementation = address(new Basket());
    }

    /// @param settings What the basket is made with. Its curator is the caller whatever it says; its keeper is the caller when it is zero.
    /// @param stocks The stocks it starts with, listed in the registry. More can be added later by the curator, a batch at a time: a basket of
    /// thousands is made in several of them.
    /// @param customWeights For a `Custom` basket, the number for each of those stocks, in the same order (300 and 100 are three quarters and a quarter).
    /// Empty for any other kind of basket.
    /// @param ref What the maker calls this basket, only announced: how an app tells which of its drafts was made
    function create(
        BasketSettings memory settings,
        address[] calldata stocks,
        uint256[] calldata customWeights,
        bytes32 ref
    ) external returns (Basket basket) {
        if (stocks.length == 0) revert NoStocks();
        settings.curator = msg.sender;
        if (settings.keeper == address(0)) settings.keeper = msg.sender;

        basket = Basket(Clones.clone(implementation));
        basket.initialize(registry, settings, stocks, customWeights);

        baskets.push(address(basket));
        isBasket[address(basket)] = true;
        madeBy[msg.sender].push(address(basket));
        emit BasketCreated(address(basket), msg.sender, settings.keeper, settings.name, settings.symbol, ref);
    }

    function count() external view returns (uint256) {
        return baskets.length;
    }

    function basketAt(uint256 position) external view returns (address) {
        return baskets[position];
    }

    function madeByOf(address creator) external view returns (address[] memory) {
        return madeBy[creator];
    }
}
