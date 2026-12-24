export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportError";
  }
}

export type NamedBytes = {
  name: string;
  path?: string;
  data: Uint8Array;
};
