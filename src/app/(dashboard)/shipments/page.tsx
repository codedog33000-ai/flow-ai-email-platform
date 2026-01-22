"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Header } from "@/components/layout/Header";
import { subscribeToShipments, createShipment } from "@/lib/firebase/client";
import type { Shipment } from "@/types";
import Link from "next/link";

export default function ShipmentsPage() {
  const { data: session } = useSession();
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    loadNumber: "",
    carrierCompany: "",
    carrierEmail: "",
    carrierContact: "",
    pickupCity: "",
    pickupState: "",
    deliveryCity: "",
    deliveryState: "",
  });

  useEffect(() => {
    if (!session?.user) return;

    const userId = (session.user as { id: string }).id;
    const unsub = subscribeToShipments(userId, (data) => {
      setShipments(data);
      setLoading(false);
    });

    return () => unsub();
  }, [session]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.user) return;

    const userId = (session.user as { id: string }).id;

    await createShipment(userId, {
      loadNumber: formData.loadNumber,
      carrier: {
        company: formData.carrierCompany,
        email: formData.carrierEmail,
        contact: formData.carrierContact,
      },
      pickup: {
        location: `${formData.pickupCity}, ${formData.pickupState}`,
        city: formData.pickupCity,
        state: formData.pickupState,
        scheduledAt: Date.now(),
      },
      delivery: {
        location: `${formData.deliveryCity}, ${formData.deliveryState}`,
        city: formData.deliveryCity,
        state: formData.deliveryState,
        scheduledAt: Date.now() + 86400000, // Tomorrow
      },
      status: "booked",
      etaHistory: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    setShowModal(false);
    setFormData({
      loadNumber: "",
      carrierCompany: "",
      carrierEmail: "",
      carrierContact: "",
      pickupCity: "",
      pickupState: "",
      deliveryCity: "",
      deliveryState: "",
    });
  };

  const getStatusColor = (status: Shipment["status"]) => {
    switch (status) {
      case "booked":
        return "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300";
      case "dispatched":
        return "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300";
      case "en_route":
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300";
      case "delivered":
        return "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300";
      case "completed":
        return "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  return (
    <div className="flex flex-col h-full">
      <Header title="Shipments" />

      <div className="flex-1 p-6 overflow-auto">
        {/* Add Shipment Button */}
        <div className="mb-6">
          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Shipment
          </button>
        </div>

        {/* Shipments Grid */}
        {loading ? (
          <div className="text-center text-gray-500 py-8">Loading shipments...</div>
        ) : shipments.length === 0 ? (
          <div className="bg-white dark:bg-gray-800 rounded-xl p-8 text-center">
            <svg
              className="w-16 h-16 mx-auto mb-4 text-gray-300"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"
              />
            </svg>
            <p className="text-lg font-medium text-gray-900 dark:text-white">No shipments yet</p>
            <p className="text-sm text-gray-500 mt-2">
              Add your first shipment to start tracking
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {shipments.map((shipment) => (
              <Link
                key={shipment.id}
                href={`/shipments/${shipment.id}`}
                className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm hover:shadow-md transition"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="font-bold text-gray-900 dark:text-white">
                    #{shipment.loadNumber}
                  </span>
                  <span className={`px-2 py-1 text-xs rounded-full ${getStatusColor(shipment.status)}`}>
                    {shipment.status.replace("_", " ")}
                  </span>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                  {shipment.carrier.company || shipment.carrier.email}
                </p>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-green-600">{shipment.pickup.city}, {shipment.pickup.state}</span>
                  <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                  </svg>
                  <span className="text-red-600">{shipment.delivery.city}, {shipment.delivery.state}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Add Shipment Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-md w-full max-h-[90vh] overflow-auto">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">Add Shipment</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Load Number
                </label>
                <input
                  type="text"
                  value={formData.loadNumber}
                  onChange={(e) => setFormData({ ...formData, loadNumber: e.target.value })}
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  placeholder="12345"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Carrier Company
                  </label>
                  <input
                    type="text"
                    value={formData.carrierCompany}
                    onChange={(e) => setFormData({ ...formData, carrierCompany: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    placeholder="ABC Trucking"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Carrier Email
                  </label>
                  <input
                    type="email"
                    value={formData.carrierEmail}
                    onChange={(e) => setFormData({ ...formData, carrierEmail: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    placeholder="driver@abc.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Contact Name
                </label>
                <input
                  type="text"
                  value={formData.carrierContact}
                  onChange={(e) => setFormData({ ...formData, carrierContact: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  placeholder="John"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Pickup City
                  </label>
                  <input
                    type="text"
                    value={formData.pickupCity}
                    onChange={(e) => setFormData({ ...formData, pickupCity: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    placeholder="Chicago"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Pickup State
                  </label>
                  <input
                    type="text"
                    value={formData.pickupState}
                    onChange={(e) => setFormData({ ...formData, pickupState: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    placeholder="IL"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Delivery City
                  </label>
                  <input
                    type="text"
                    value={formData.deliveryCity}
                    onChange={(e) => setFormData({ ...formData, deliveryCity: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    placeholder="Dallas"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Delivery State
                  </label>
                  <input
                    type="text"
                    value={formData.deliveryState}
                    onChange={(e) => setFormData({ ...formData, deliveryState: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    placeholder="TX"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
                >
                  Add Shipment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
