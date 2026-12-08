import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";

export function reminderEnabled(user: string) {
  return SecureStore.getItemAsync("reminders." + user);
}

export async function setReminderEnabled(user: string, enabled: boolean) {
  if (enabled) {
    await Notifications.setNotificationChannelAsync("agenda", {
      name: "FlexFlow",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    const permissions = await Notifications.requestPermissionsAsync();
    if (!permissions.granted) throw new Error("Notification permission denied");
  }
  await SecureStore.setItemAsync("reminders." + user, enabled ? "yes" : "no");
}

let scheduled = Promise.resolve();

export function replaceReminders(days: { date: Date; count: number }[]) {
  const next = scheduled.catch(() => undefined).then(() => updateSchedule(days));
  scheduled = next;
  return next;
}

async function updateSchedule(days: { date: Date; count: number }[]) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const day of days) {
    if (!day.count || day.date.getTime() <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: "FlexFlow", body: String(day.count) + " · FlexFlow" },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: day.date, channelId: "agenda" },
    });
  }
}
