import type { Address, Hex } from "viem";
import { z } from "zod";

export function lowercase(address: Address): Address {
  return address.toLowerCase() as Address;
}

export function isSameAddress(a: Address, b: Address): boolean {
  return lowercase(a) === lowercase(b);
}

function hexOfBytes(bytes: number, what: string) {
  return z
    .string()
    .regex(new RegExp(`^0x[0-9a-fA-F]{${bytes * 2}}$`), `must be ${what}`);
}

export const addressSchema = hexOfBytes(20, "a 0x address").transform(
  value => value as Address
);

export const bytes32Schema = hexOfBytes(32, "32 bytes of 0x hex").transform(
  value => value as Hex
);
