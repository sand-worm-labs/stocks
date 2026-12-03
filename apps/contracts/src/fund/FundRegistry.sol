// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

/// @notice What has been made a fund, and by whom. Anyone may publish research on anything that can be invested in: their own `StrategyFund` or
/// basket, or someone else's ETF. A fund here is that pair, the publisher and what the money goes into.
/// @dev Only a fingerprint of the research and where to read it are kept, so anyone can check what they read is what was published. Every version is
/// kept: what was said when a person put their money in can always be looked up. This says who published what and when, not that it is right, and
/// not that the address is safe to put money in: whoever lists funds decides that.
contract FundRegistry {
    struct Research {
        bytes32 contentHash;
        string uri;
        uint64 publishedAt;
    }

    mapping(address publisher => mapping(address target => Research[])) private versions;

    event ResearchPublished(
        address indexed publisher, address indexed target, uint256 indexed version, bytes32 contentHash, string uri
    );

    error NothingThere(address target);
    error NoResearch();

    /// @notice Publishes your research on a basket or strategy fund, which makes it a fund of yours. Publishing again adds a version.
    function publish(address target, bytes32 contentHash, string calldata uri) external {
        if (target.code.length == 0) revert NothingThere(target);
        if (contentHash == bytes32(0) || bytes(uri).length == 0) revert NoResearch();

        Research[] storage published = versions[msg.sender][target];
        published.push(Research(contentHash, uri, uint64(block.timestamp)));
        emit ResearchPublished(msg.sender, target, published.length, contentHash, uri);
    }

    function isFund(address publisher, address target) external view returns (bool) {
        return versions[publisher][target].length > 0;
    }

    function versionCount(address publisher, address target) external view returns (uint256) {
        return versions[publisher][target].length;
    }

    /// @notice A version of a fund's research, the first being 1
    function researchAt(address publisher, address target, uint256 version) external view returns (Research memory) {
        Research[] storage published = versions[publisher][target];
        if (version == 0 || version > published.length) revert NoResearch();
        return published[version - 1];
    }
}
