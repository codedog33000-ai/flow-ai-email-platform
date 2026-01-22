"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Header } from "@/components/layout/Header";
import { subscribeToQueue } from "@/lib/firebase/client";
import { ref, get, set } from "firebase/database";
import { getFirebaseDatabase } from "@/lib/firebase/config";
import type { QueueItem } from "@/types";

interface AutomationSettings {
  enabled: boolean;
  etaFollowUpEnabled: boolean;
  etaIntervalHours: number;
}

export default function AutomationPage() {
  const { data: session } = useSession();
  const [settings, setSettings] = useState<AutomationSettings>({
    enabled: false,
    etaFollowUpEnabled: true,
    etaIntervalHours: 4,
  });
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!session?.user) return;

    const userId = (session.user as { id: string }).id;

    // Load settings
    const loadSettings = async () => {
      const db = getFirebaseDatabase();
      const settingsRef = ref(db, `users/${userId}/settings`);
      const snapshot = await get(settingsRef);
      if (snapshot.exists()) {
        const data = snapshot.val();
        setSettings({
          enabled: data.automationEnabled || false,
          etaFollowUpEnabled: data.etaFollowUpEnabled !== false,
          etaIntervalHours: data.etaIntervalHours || 4,
        });
      }
      setLoading(false);
    };

    loadSettings();

    // Subscribe to queue
    const unsub = subscribeToQueue(userId, setQueue);

    return () => unsub();
  }, [session]);

  const handleToggle = async (key: keyof AutomationSettings) => {
    if (!session?.user) return;

    const userId = (session.user as { id: string }).id;
    const db = getFirebaseDatabase();

    const newSettings = { ...settings, [key]: !settings[key] };
    setSettings(newSettings);

    setSaving(true);
    try {
      const settingsRef = ref(db, `users/${userId}/settings`);
      await set(settingsRef, {
        automationEnabled: newSettings.enabled,
        etaFollowUpEnabled: newSettings.etaFollowUpEnabled,
        etaIntervalHours: newSettings.etaIntervalHours,
      });
    } catch (error) {
      console.error("Failed to save settings:", error);
      // Revert on error
      setSettings(settings);
    }
    setSaving(false);
  };

  const handleIntervalChange = async (hours: number) => {
    if (!session?.user) return;

    const userId = (session.user as { id: string }).id;
    const db = getFirebaseDatabase();

    const newSettings = { ...settings, etaIntervalHours: hours };
    setSettings(newSettings);

    setSaving(true);
    try {
      const settingsRef = ref(db, `users/${userId}/settings/etaIntervalHours`);
      await set(settingsRef, hours);
    } catch (error) {
      console.error("Failed to save interval:", error);
    }
    setSaving(false);
  };

  const pendingCount = queue.filter((q) => q.status === "pending").length;
  const retryCount = queue.filter((q) => q.status === "retry").length;
  const sendingCount = queue.filter((q) => q.status === "sending").length;

  return (
    <div className="flex flex-col h-full">
      <Header title="Automation" />

      <div className="flex-1 p-6 overflow-auto">
        <div className="max-w-3xl space-y-6">
          {/* Main Toggle */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  Email Automation
                </h2>
                <p className="text-gray-600 dark:text-gray-400 mt-1">
                  Automatically send ETA follow-up emails to carriers
                </p>
              </div>
              <button
                onClick={() => handleToggle("enabled")}
                disabled={loading || saving}
                className={`relative w-14 h-8 rounded-full transition-colors ${
                  settings.enabled
                    ? "bg-blue-600"
                    : "bg-gray-300 dark:bg-gray-600"
                }`}
              >
                <span
                  className={`absolute top-1 w-6 h-6 bg-white rounded-full shadow transition-transform ${
                    settings.enabled ? "translate-x-7" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Settings */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              Automation Settings
            </h3>

            <div className="space-y-4">
              {/* ETA Follow-ups */}
              <div className="flex items-center justify-between py-3 border-b border-gray-200 dark:border-gray-700">
                <div>
                  <p className="font-medium text-gray-900 dark:text-white">
                    ETA Follow-up Emails
                  </p>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Automatically request ETA updates from carriers
                  </p>
                </div>
                <button
                  onClick={() => handleToggle("etaFollowUpEnabled")}
                  disabled={loading || saving}
                  className={`relative w-12 h-6 rounded-full transition-colors ${
                    settings.etaFollowUpEnabled
                      ? "bg-green-600"
                      : "bg-gray-300 dark:bg-gray-600"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                      settings.etaFollowUpEnabled
                        ? "translate-x-6"
                        : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>

              {/* Interval */}
              <div className="py-3">
                <p className="font-medium text-gray-900 dark:text-white mb-2">
                  Follow-up Interval
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
                  How often to send follow-up emails (if no reply received)
                </p>
                <div className="flex gap-2">
                  {[2, 4, 6, 8].map((hours) => (
                    <button
                      key={hours}
                      onClick={() => handleIntervalChange(hours)}
                      disabled={loading || saving}
                      className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                        settings.etaIntervalHours === hours
                          ? "bg-blue-600 text-white"
                          : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                      }`}
                    >
                      {hours} hours
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Queue Status */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              Email Queue
            </h3>

            <div className="grid grid-cols-3 gap-4 mb-4">
              <div className="bg-yellow-50 dark:bg-yellow-900/20 rounded-lg p-4">
                <p className="text-2xl font-bold text-yellow-600">{pendingCount}</p>
                <p className="text-sm text-yellow-700 dark:text-yellow-400">Pending</p>
              </div>
              <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4">
                <p className="text-2xl font-bold text-blue-600">{sendingCount}</p>
                <p className="text-sm text-blue-700 dark:text-blue-400">Sending</p>
              </div>
              <div className="bg-orange-50 dark:bg-orange-900/20 rounded-lg p-4">
                <p className="text-2xl font-bold text-orange-600">{retryCount}</p>
                <p className="text-sm text-orange-700 dark:text-orange-400">Retry</p>
              </div>
            </div>

            {queue.length > 0 && (
              <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-gray-700">
                    <tr>
                      <th className="px-4 py-2 text-left text-gray-600 dark:text-gray-300">
                        To
                      </th>
                      <th className="px-4 py-2 text-left text-gray-600 dark:text-gray-300">
                        Subject
                      </th>
                      <th className="px-4 py-2 text-left text-gray-600 dark:text-gray-300">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                    {queue.slice(0, 5).map((item) => (
                      <tr key={item.id}>
                        <td className="px-4 py-2 text-gray-900 dark:text-white">
                          {item.to}
                        </td>
                        <td className="px-4 py-2 text-gray-600 dark:text-gray-400 truncate max-w-[200px]">
                          {item.subject}
                        </td>
                        <td className="px-4 py-2">
                          <span
                            className={`px-2 py-0.5 text-xs rounded-full ${
                              item.status === "pending"
                                ? "bg-yellow-100 text-yellow-800"
                                : item.status === "sending"
                                  ? "bg-blue-100 text-blue-800"
                                  : item.status === "retry"
                                    ? "bg-orange-100 text-orange-800"
                                    : "bg-gray-100 text-gray-800"
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {queue.length === 0 && (
              <p className="text-center text-gray-500 dark:text-gray-400 py-4">
                No emails in queue
              </p>
            )}
          </div>

          {/* Info */}
          <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
            <h4 className="font-medium text-blue-900 dark:text-blue-300 mb-2">
              How automation works
            </h4>
            <ul className="text-sm text-blue-800 dark:text-blue-400 space-y-1">
              <li>
                1. Add a shipment with carrier email
              </li>
              <li>
                2. The system automatically sends an ETA request email
              </li>
              <li>
                3. If no reply is received, follow-up emails are sent at your configured interval
              </li>
              <li>
                4. Carrier replies are automatically tracked in the conversation
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
