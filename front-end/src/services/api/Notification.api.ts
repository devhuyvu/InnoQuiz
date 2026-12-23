import { privateApi } from "../../utils/axiosInstance";

export interface SystemBroadcast {
  id: string;
  title: string;
  message: string;
  createdAt: string;
}

export interface InboxBroadcast extends SystemBroadcast {
  isRead: boolean;
}

const path = "/notifications";
const timeFormat = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

export function formatNotificationDate(date: string) {
  return timeFormat.format(new Date(date));
}

export const notificationApi = {
  async inbox(signal: AbortSignal) {
    const response = await privateApi.get<{ data: InboxBroadcast[] }>(path, { signal });
    return response.data.data;
  },
  async broadcasts(signal: AbortSignal) {
    const response = await privateApi.get<{ data: SystemBroadcast[] }>(path + "/broadcasts", { signal });
    return response.data.data;
  },
  async publish(input: Pick<SystemBroadcast, "id" | "title" | "message">) {
    const response = await privateApi.post<{ data: SystemBroadcast }>(path + "/broadcasts", input);
    return response.data.data;
  },
  async updateReceipts(ids: string[], action: "read" | "dismiss") {
    await privateApi.patch(path + "/receipts", { ids, action });
  },
};
