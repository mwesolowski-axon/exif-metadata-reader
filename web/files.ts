export function snapshotFiles(files: File[]): File[] {
  return files.map(
    (file) =>
      new File([file], file.name, {
        type: file.type || "application/octet-stream",
        lastModified: file.lastModified,
      }),
  );
}
