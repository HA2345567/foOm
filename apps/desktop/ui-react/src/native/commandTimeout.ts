/** A stalled native IPC reply must not hold a renderer control queue forever. */
export async function withNativeCommandTimeout<T>(
  operation: Promise<T>,
  message: string,
  timeoutMs = 5000,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
