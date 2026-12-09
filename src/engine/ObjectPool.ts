export class ObjectPool<T> {
  private readonly _factory: () => T;
  private readonly _reset: (item: T) => void;
  private readonly _free: T[] = [];
  private readonly _active: T[] = [];

  constructor(factory: () => T, reset: (item: T) => void, initialSize: number) {
    this._factory = factory;
    this._reset = reset;

    for (let i = 0; i < initialSize; i++) {
      const item = this._factory();
      this._reset(item);
      this._free.push(item);
    }
  }

  acquire(): T {
    let item: T;
    if (this._free.length > 0) {
      item = this._free.pop()!;
    } else {
      item = this._factory();
      this._reset(item);
    }
    this._active.push(item);
    return item;
  }

  release(item: T): void {
    const index = this._active.indexOf(item);
    if (index === -1) {
      return;
    }

    const lastIndex = this._active.length - 1;
    if (index !== lastIndex) {
      this._active[index] = this._active[lastIndex]!;
    }
    this._active.pop();

    this._reset(item);
    this._free.push(item);
  }

  releaseAll(): void {
    for (let i = 0; i < this._active.length; i++) {
      const item = this._active[i]!;
      this._reset(item);
      this._free.push(item);
    }
    this._active.length = 0;
  }

  getActive(): readonly T[] {
    return this._active;
  }

  get activeCount(): number {
    return this._active.length;
  }
}
