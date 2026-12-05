// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

/// @notice When a strategy may buy, onchain: the app's `schedule` rule (every Monday, the 1st of each month, 15 March every year), worked out
/// from the block's time. Days are New York dates, daylight saving included. Market holidays are not known about, as in the app.
/// @dev The twin of apps/api/src/features/strategies/rules/trading-days.ts; test/TradingCalendar.t.sol holds the two to the same answers.
library TradingCalendar {
    /// @dev `every`: 0 no schedule (any day), 1 day, 2 week, 3 month, 4 quarter, 5 year
    struct Schedule {
        uint8 every;
        // Every second week, every third month and so on, counted from `from`; 0 and 1 both mean every one
        uint8 interval;
        // Bit 0 is Monday, bit 6 is Sunday
        uint8 weekdays;
        // For a month, a quarter or a year. A day past the end of a month means its last day.
        uint8 day;
        // For a year: 1 is January
        uint8 month;
        // The first date the rule counts from, in days since 1 January 1970; 0 for none
        uint32 from;
    }

    uint8 internal constant NONE = 0;
    uint8 internal constant DAILY = 1;
    uint8 internal constant WEEKLY = 2;
    uint8 internal constant MONTHLY = 3;
    uint8 internal constant QUARTERLY = 4;
    uint8 internal constant YEARLY = 5;

    error BadSchedule();

    function check(Schedule memory s) internal pure {
        if (s.every > YEARLY) revert BadSchedule();
        if (s.every == WEEKLY && (s.weekdays == 0 || s.weekdays > 127)) revert BadSchedule();
        if (s.every >= MONTHLY && (s.day == 0 || s.day > 31)) revert BadSchedule();
        if (s.every == YEARLY && (s.month == 0 || s.month > 12)) revert BadSchedule();
        if (s.interval > 1 && s.from == 0) revert BadSchedule();
    }

    function isTradingDay(Schedule memory s, uint256 timestamp) internal pure returns (bool) {
        if (s.every == NONE) return true;
        uint256 day = newYorkDay(timestamp);
        if (day < s.from) return false;
        if (s.interval > 1 && (_period(s.every, day) - _period(s.every, s.from)) % s.interval != 0) return false;

        if (s.every == DAILY) return true;
        // 1 January 1970 was a Thursday
        if (s.every == WEEKLY) return s.weekdays & (1 << ((day + 3) % 7)) != 0;

        (uint256 year, uint256 month, uint256 date) = civil(day);
        uint256 last = _daysIn(year, month);
        if (date != (s.day < last ? s.day : last)) return false;
        if (s.every == MONTHLY) return true;
        if (s.every == QUARTERLY) return (month - 1) % 3 == 0;
        return month == s.month;
    }

    /// @notice The date in New York at a moment, in days since 1 January 1970
    function newYorkDay(uint256 timestamp) internal pure returns (uint256) {
        (uint256 year,,) = civil(timestamp / 1 days);
        // Summer time runs from 2am on the second Sunday of March to 2am on the first Sunday of November
        uint256 starts = _sunday(year, 3, 2) * 1 days + 7 hours;
        uint256 ends = _sunday(year, 11, 1) * 1 days + 6 hours;
        uint256 behind = timestamp >= starts && timestamp < ends ? 4 hours : 5 hours;
        return (timestamp - behind) / 1 days;
    }

    /// @dev The nth Sunday of a month, in days since 1970
    function _sunday(uint256 year, uint256 month, uint256 nth) private pure returns (uint256) {
        uint256 first = daysFrom(year, month, 1);
        // Day 3 (4 January 1970) was a Sunday
        uint256 toSunday = (3 + 7 - (first % 7)) % 7;
        return first + toSunday + (nth - 1) * 7;
    }

    function _period(uint8 every, uint256 day) private pure returns (uint256) {
        if (every == DAILY) return day;
        // Each week starts on a Monday
        if (every == WEEKLY) return (day + 3) / 7;
        (uint256 year, uint256 month,) = civil(day);
        if (every == MONTHLY) return year * 12 + month - 1;
        if (every == QUARTERLY) return (year * 12 + month - 1) / 3;
        return year;
    }

    function _daysIn(uint256 year, uint256 month) private pure returns (uint256) {
        if (month == 2) return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0 ? 29 : 28;
        return month == 4 || month == 6 || month == 9 || month == 11 ? 30 : 31;
    }

    /// @dev Days since 1970 to year, month, day, and back: H. Hinnant's `civil_from_days` and `days_from_civil`, for dates from 1970
    function civil(uint256 day) internal pure returns (uint256 year, uint256 month, uint256 date) {
        uint256 z = day + 719468;
        uint256 era = z / 146097;
        uint256 doe = z - era * 146097;
        uint256 yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
        uint256 doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        uint256 mp = (5 * doy + 2) / 153;
        date = doy - (153 * mp + 2) / 5 + 1;
        month = mp < 10 ? mp + 3 : mp - 9;
        year = yoe + era * 400 + (month <= 2 ? 1 : 0);
    }

    function daysFrom(uint256 year, uint256 month, uint256 date) internal pure returns (uint256) {
        uint256 y = month <= 2 ? year - 1 : year;
        uint256 era = y / 400;
        uint256 yoe = y - era * 400;
        uint256 doy = (153 * (month > 2 ? month - 3 : month + 9) + 2) / 5 + date - 1;
        uint256 doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        return era * 146097 + doe - 719468;
    }
}
