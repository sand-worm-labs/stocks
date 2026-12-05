/// Items that arrive over time, kept from the first, for any number of readers. Each reader gets everything from the start, then each new
/// item as it arrives, until the feed ends. A reader that leaves stops only itself: the feed goes on for the others and for whoever comes
/// later.
export class LiveFeed<Item> {
  private readonly items: Item[] = [];
  private isEnded = false;
  // Wakes the readers that are waiting for the next item
  private wake: () => void = () => undefined;
  private next = this.nextArrival();

  get ended() {
    return this.isEnded;
  }

  push(item: Item) {
    if (this.isEnded) return;
    this.items.push(item);
    this.handleArrival();
  }

  end() {
    if (this.isEnded) return;
    this.isEnded = true;
    this.handleArrival();
  }

  /// Everything so far, then each new item, until the feed ends or `signal` says the reader has left
  async *read(signal?: AbortSignal): AsyncGenerator<Item> {
    let index = 0;
    while (!signal?.aborted) {
      if (index < this.items.length) {
        yield this.items[index++] as Item;
        continue;
      }
      if (this.isEnded) return;
      await Promise.race([this.next, waitForAbort(signal)]);
    }
  }

  private nextArrival() {
    return new Promise<void>(resolve => (this.wake = resolve));
  }

  private handleArrival() {
    const wake = this.wake;
    this.next = this.nextArrival();
    wake();
  }
}

const waitForAbort = (signal?: AbortSignal) =>
  new Promise<void>(resolve =>
    signal?.addEventListener("abort", () => resolve(), { once: true })
  );
