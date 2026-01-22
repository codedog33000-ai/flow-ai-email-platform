"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Header } from "@/components/layout/Header";
import { subscribeToShipments } from "@/lib/firebase/client";
import type { Shipment } from "@/types";

export default function MapPage() {
  const { data: session } = useSession();
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session?.user) return;

    const userId = (session.user as { id: string }).id;
    const unsub = subscribeToShipments(userId, (data) => {
      setShipments(data);
      setLoading(false);
    });

    return () => unsub();
  }, [session]);

  const activeShipments = shipments.filter(
    (s) => s.status !== "completed" && s.status !== "delivered"
  );

  return (
    <div className="flex flex-col h-full">
      <Header title="Shipment Map" />

      <div className="flex-1 p-6 overflow-auto">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
          {/* Map Placeholder */}
          <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-xl shadow-sm overflow-hidden">
            <div className="h-full min-h-[400px] flex items-center justify-center bg-gray-100 dark:bg-gray-700">
              <div className="text-center p-8">
                <svg
                  className="w-16 h-16 mx-auto mb-4 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"
                  />
                </svg>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                  Google Maps Integration
                </h3>
                <p className="text-gray-500 dark:text-gray-400 mb-4">
                  Map view will display shipment locations once configured.
                </p>
                <p className="text-sm text-gray-400 dark:text-gray-500">
                  Add your Google Maps API key in the environment variables to enable the map.
                </p>
              </div>
            </div>
          </div>

          {/* Shipment List */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="font-semibold text-gray-900 dark:text-white">
                Active Shipments
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {activeShipments.length} shipment
                {activeShipments.length !== 1 ? "s" : ""} in transit
              </p>
            </div>

            <div className="divide-y divide-gray-200 dark:divide-gray-700 max-h-[500px] overflow-auto">
              {loading ? (
                <div className="p-4 text-center text-gray-500">Loading...</div>
              ) : activeShipments.length === 0 ? (
                <div className="p-4 text-center text-gray-500">
                  No active shipments
                </div>
              ) : (
                activeShipments.map((shipment) => (
                  <div
                    key={shipment.id}
                    className="p-4 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-gray-900 dark:text-white">
                        #{shipment.loadNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-xs rounded-full ${
                          shipment.status === "en_route"
                            ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300"
                            : shipment.status === "dispatched"
                              ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300"
                              : "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300"
                        }`}
                      >
                        {shipment.status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                      {shipment.carrier.company || shipment.carrier.email}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <span className="text-green-600 dark:text-green-400">
                        {shipment.pickup.city}, {shipment.pickup.state}
                      </span>
                      <svg
                        className="w-3 h-3"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M17 8l4 4m0 0l-4 4m4-4H3"
                        />
                      </svg>
                      <span className="text-red-600 dark:text-red-400">
                        {shipment.delivery.city}, {shipment.delivery.state}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
