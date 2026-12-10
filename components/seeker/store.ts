"use client";
import { useMemo } from "react";
import { accountSeeker } from "@/lib/account-data";
import { useDemoSession } from "@/components/auth/demo-session";
import { useRecruiting } from "@/components/platform/recruiting-store";

export function useSeeker() {
  const { user } = useDemoSession();
  const remote = useRecruiting();
  const data = useMemo(() => remote.data.seeker || accountSeeker(user), [remote.data.seeker, user]);
  return { data, ready: remote.ready, available: Boolean(remote.data.seeker), error: remote.error, refresh: remote.refresh, mutate: remote.mutate };
}

export async function readAttachment(file: File, kind: "avatar" | "pdf"): Promise<string> {
  const limit = kind === "avatar" ? 512 * 1024 : 1024 * 1024;
  const types = kind === "avatar" ? ["image/png", "image/jpeg", "image/webp"] : ["application/pdf"];
  if (!types.includes(file.type)) throw new Error(kind === "avatar" ? "Выбери PNG, JPEG или WebP." : "Выбери файл в формате PDF.");
  if (file.size > limit) throw new Error(kind === "avatar" ? "Фото должно быть не больше 512 КБ." : "PDF должен быть не больше 1 МБ.");
  if (kind === "pdf") {
    const header = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
    if (header !== "%PDF-") throw new Error("Файл не похож на PDF. Выбери другой документ.");
  }
  const result = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Не удалось прочитать файл. Попробуй ещё раз."));
    reader.readAsDataURL(file);
  });
  if (kind === "avatar") {
    await new Promise<void>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Изображение повреждено. Выбери другое фото."));
      image.src = result;
    });
  }
  return result;
}
