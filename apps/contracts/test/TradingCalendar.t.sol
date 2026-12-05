// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";

import {TradingCalendar} from "../src/vault/TradingCalendar.sol";

/// @dev The onchain schedule against the app's own answers (apps/api/test/features/invest/calendar-vectors.spec.ts writes them)
contract TradingCalendarTest is Test {
    function test_givesTheSameAnswersAsTheApp() public view {
        string memory json = vm.readFile("test/vectors/trading-days.json");
        uint256[] memory every = vm.parseJsonUintArray(json, ".every");
        uint256[] memory interval = vm.parseJsonUintArray(json, ".interval");
        uint256[] memory weekdays = vm.parseJsonUintArray(json, ".weekdays");
        uint256[] memory day = vm.parseJsonUintArray(json, ".day");
        uint256[] memory month = vm.parseJsonUintArray(json, ".month");
        uint256[] memory from = vm.parseJsonUintArray(json, ".from");
        uint256[] memory timestamp = vm.parseJsonUintArray(json, ".timestamp");
        bool[] memory expected = vm.parseJsonBoolArray(json, ".isTradingDay");

        assertGt(expected.length, 500);
        for (uint256 i = 0; i < expected.length; i++) {
            TradingCalendar.Schedule memory rule = TradingCalendar.Schedule(
                uint8(every[i]),
                uint8(interval[i]),
                uint8(weekdays[i]),
                uint8(day[i]),
                uint8(month[i]),
                uint32(from[i])
            );
            assertEq(TradingCalendar.isTradingDay(rule, timestamp[i]), expected[i], vm.toString(i));
        }
    }

    function test_theDayTurnsAtMidnightInNewYork_summerAndWinter() public pure {
        // 7 Dec 2026 04:59 UTC is still the 6th in New York; 05:00 is the 7th
        assertEq(TradingCalendar.newYorkDay(1796619599), TradingCalendar.daysFrom(2026, 12, 6));
        assertEq(TradingCalendar.newYorkDay(1796619600), TradingCalendar.daysFrom(2026, 12, 7));
        // 1 July 2027 03:59 UTC is still 30 June; 04:00 is 1 July
        assertEq(TradingCalendar.newYorkDay(1814414399), TradingCalendar.daysFrom(2027, 6, 30));
        assertEq(TradingCalendar.newYorkDay(1814414400), TradingCalendar.daysFrom(2027, 7, 1));
    }

    function testFuzz_aDayAndItsDateGoBothWays(uint32 day) public pure {
        vm.assume(day < 100_000);
        (uint256 year, uint256 month, uint256 date) = TradingCalendar.civil(day);
        assertEq(TradingCalendar.daysFrom(year, month, date), day);
    }
}
