// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {VaultMaker} from "../src/factory/VaultMaker.sol";
import {StrategyFund} from "../src/fund/StrategyFund.sol";
import {StrategyVault} from "../src/vault/StrategyVault.sol";
import {VaultFixture} from "./StrategyVault.t.sol";

contract VaultMakerTest is VaultFixture {
    VaultMaker private maker;
    address private person = address(0xbeef);

    event VaultMade(address indexed owner, address indexed vault, string details);

    function setUp() public override {
        super.setUp();
        maker = new VaultMaker(keccak256(type(StrategyVault).creationCode), keccak256(type(StrategyFund).creationCode));
    }

    function _setups() private view returns (StrategyVault.StockSetup[] memory setups) {
        setups = new StrategyVault.StockSetup[](2);
        setups[0] = StrategyVault.StockSetup(address(nvda), address(nvdaPool), address(router), 10);
        setups[1] = StrategyVault.StockSetup(address(aapl), address(aaplPool), address(router), 10);
    }

    function _vaultArgs(address owner) private view returns (bytes memory) {
        return abi.encode(owner, callbackProxy, address(usdc), executor, baseRules(), _setups(), noMoreRules());
    }

    function test_makesAVaultThatBelongsToTheOneAsking() public {
        vm.prank(person);
        address made = maker.makeVault(type(StrategyVault).creationCode, _vaultArgs(person), "{}");
        assertEq(StrategyVault(payable(made)).owner(), person);
    }

    function test_refusesAVaultInAnothersName() public {
        vm.expectRevert(VaultMaker.NotForYou.selector);
        maker.makeVault(type(StrategyVault).creationCode, _vaultArgs(person), "{}");
    }

    function test_refusesAnyOtherCode() public {
        vm.expectRevert(VaultMaker.NotTheApprovedCode.selector);
        maker.makeVault(type(VaultMaker).creationCode, _vaultArgs(address(this)), "{}");
    }

    function test_makesAFundItsMakerManages() public {
        bytes memory args = abi.encode(
            person, "Steady", "STDY", callbackProxy, address(usdc), executor, baseRules(), _setups(), noMoreRules()
        );
        vm.prank(person);
        address made = maker.makeFund(type(StrategyFund).creationCode, args, "{}");
        assertEq(StrategyFund(made).manager(), person);
        assertEq(StrategyFund(made).vault().owner(), made);
    }
}
