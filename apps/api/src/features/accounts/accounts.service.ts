import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";

import { Profile } from "@/features/accounts/entities/profile.entity";
import { Wallet } from "@/features/accounts/entities/wallet.entity";

@Injectable()
export class AccountsService {
  constructor(private readonly dataSource: DataSource) {}

  // The addresses of every wallet the person has used here on this chain, lowercase
  async wallets(userId: string, chainId: number) {
    const repository = this.dataSource.getRepository(Wallet);
    const linked = await repository.findBy({ userId, chainId });
    return linked.map(({ address }) => address);
  }

  // Every address anyone has used here on this chain, each once
  async everyWallet(chainId: number) {
    const repository = this.dataSource.getRepository(Wallet);
    const linked = await repository.findBy({ chainId });
    const addresses = linked.map(({ address }) => address);
    return [...new Set(addresses)];
  }

  // Whether they have signed in here before, from any browser
  exists(userId: string) {
    const repository = this.dataSource.getRepository(Profile);
    return repository.existsBy({ userId });
  }

  // Makes the account the first time a person signs in, and notes any wallet of theirs it has not seen. Safe to run on every sign-in:
  // what exists is left alone. Only addresses are kept, never a key.
  async ensure(userId: string, addresses: string[], chainId: number) {
    await this.dataSource.transaction(async tx => {
      await tx
        .createQueryBuilder()
        .insert()
        .into(Profile)
        .values({ userId })
        .orIgnore()
        .execute();
      if (addresses.length === 0) return;
      await tx
        .createQueryBuilder()
        .insert()
        .into(Wallet)
        .values(
          addresses.map(address => ({
            userId,
            address: address.toLowerCase(),
            chainId,
          }))
        )
        .orIgnore()
        .execute();
    });
  }
}
