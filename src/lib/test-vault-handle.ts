import type { LocalDirectoryHandle } from './local-vault';

type TestVaultMetadata = {
  format: string;
  version: number;
  vaultId: string;
  keywords: string[];
  items: { parent: string; file: string; keywords: string[] }[];
};

export async function createTestVaultHandle(basePath = '/test-vault'): Promise<LocalDirectoryHandle> {
  const metaRes = await fetch(`${basePath}/vaultx.json`);
  if (!metaRes.ok) throw new Error('Could not load test vault metadata.');
  const metadataText = await metaRes.text();
  const metadata: TestVaultMetadata = JSON.parse(metadataText);

  const parentMap = new Map<string, Set<string>>();
  for (const item of metadata.items) {
    if (!parentMap.has(item.parent)) parentMap.set(item.parent, new Set());
    parentMap.get(item.parent)!.add(item.file);
  }

  function createFileHandle(name: string, url: string): FileSystemFileHandle {
    let cachedFile: File | null = null;
    return {
      kind: 'file',
      name,
      async isSameEntry(other: FileSystemHandle) { return this === other; },
      async getFile() {
        if (cachedFile) return cachedFile;
        const res = await fetch(url);
        if (!res.ok) throw new DOMException(`Could not read ${name}`, 'NotFoundError');
        const blob = await res.blob();
        cachedFile = new File([blob], name, { type: blob.type, lastModified: Date.now() });
        return cachedFile;
      },
      async createWritable() {
        throw new DOMException('Test vault is read-only in preview mode.', 'NotAllowedError');
      },
    } as unknown as FileSystemFileHandle;
  }

  function createFolderHandle(folderName: string, files: Set<string>): LocalDirectoryHandle {
    const fileEntries = new Map<string, FileSystemFileHandle>();
    for (const file of files) {
      fileEntries.set(file, createFileHandle(file, `${basePath}/${encodeURIComponent(folderName)}/${encodeURIComponent(file)}`));
    }

    return {
      kind: 'directory',
      name: folderName,
      async isSameEntry(other: FileSystemHandle) { return this === other; },
      async queryPermission() { return 'granted' as PermissionState; },
      async requestPermission() { return 'granted' as PermissionState; },
      async *values() {
        for (const fileHandle of fileEntries.values()) {
          yield fileHandle;
        }
      },
      async getFileHandle(fileName: string) {
        const handle = fileEntries.get(fileName);
        if (!handle) throw new DOMException(`File not found: ${fileName}`, 'NotFoundError');
        return handle;
      },
      async getDirectoryHandle(name: string) {
        throw new DOMException(`Subdirectory not found: ${name}`, 'NotFoundError');
      },
      async removeEntry() {
        throw new DOMException('Test vault is read-only in preview mode.', 'NotAllowedError');
      },
    } as unknown as LocalDirectoryHandle;
  }

  const rootFiles = new Map<string, FileSystemFileHandle>();
  rootFiles.set('vaultx.json', {
    kind: 'file',
    name: 'vaultx.json',
    async isSameEntry(other: FileSystemHandle) { return this === other; },
    async getFile() {
      return new File([metadataText], 'vaultx.json', { type: 'application/json', lastModified: Date.now() });
    },
    async createWritable() {
      throw new DOMException('Test vault is read-only in preview mode.', 'NotAllowedError');
    },
  } as unknown as FileSystemFileHandle);

  const folderEntries = new Map<string, LocalDirectoryHandle>();
  for (const [folderName, files] of parentMap.entries()) {
    folderEntries.set(folderName, createFolderHandle(folderName, files));
  }

  return {
    kind: 'directory',
    name: 'Test Vault',
    async isSameEntry(other: FileSystemHandle) { return this === other; },
    async queryPermission() { return 'granted' as PermissionState; },
    async requestPermission() { return 'granted' as PermissionState; },
    async *values() {
      for (const fileHandle of rootFiles.values()) {
        yield fileHandle;
      }
      for (const dirHandle of folderEntries.values()) {
        yield dirHandle;
      }
    },
    async getFileHandle(fileName: string) {
      const handle = rootFiles.get(fileName);
      if (!handle) throw new DOMException(`File not found: ${fileName}`, 'NotFoundError');
      return handle;
    },
    async getDirectoryHandle(folderName: string) {
      const handle = folderEntries.get(folderName);
      if (!handle) throw new DOMException(`Directory not found: ${folderName}`, 'NotFoundError');
      return handle;
    },
    async removeEntry() {
      throw new DOMException('Test vault is read-only in preview mode.', 'NotAllowedError');
    },
  } as unknown as LocalDirectoryHandle;
}
