const tails = new Map<string, Promise<unknown>>();

/**
 * Chạy lần lượt các việc cùng khoá, để hai yêu cầu đến cùng lúc không cùng vượt qua bước kiểm tra
 * (đặt trùng giờ, hoàn tiền hai lần). Khoá nằm trong bộ nhớ nên chỉ đúng khi API chạy 1 instance.
 */
export async function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const run = (tails.get(key) ?? Promise.resolve()).then(task);
  const tail = run.catch(() => undefined);
  tails.set(key, tail);
  try {
    return await run;
  } finally {
    if (tails.get(key) === tail) tails.delete(key);
  }
}
