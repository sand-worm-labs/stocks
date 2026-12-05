import type { Address, Hex } from "viem";
import { z } from "zod";

export function toLowercaseAddress(address: Address): Address {
  return address.toLowerCase() as Address;
}

export function isSameAddress(first: Address, second: Address): boolean {
  return toLowercaseAddress(first) === toLowercaseAddress(second);
}

function createHexSchema(bytes: number, what: string) {
  return z
    .string()
    .regex(new RegExp(`^0x[0-9a-fA-F]{${bytes * 2}}$`), `must be ${what}`);
}

export const addressSchema = createHexSchema(20, "a 0x address").transform(
  value => value as Address
);

export const bytes32Schema = createHexSchema(
  32,
  "32 bytes of 0x hex"
).transform(value => value as Hex);
