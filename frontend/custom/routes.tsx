// === AVANCER SIMPLEMENT — Custom Routes ===
import React from 'react';
import { Routes, Route } from 'react-router-dom';

const VaultPage = React.lazy(() => import('./components/Vault/VaultPage'));

const CustomRoutes = () => (
    <Routes>
        <Route
            path="vault/*"
            element={
                <React.Suspense fallback={<div className="p-4 animate-pulse text-gray-400">Chargement Vault...</div>}>
                    <VaultPage />
                </React.Suspense>
            }
        />
    </Routes>
);

export default CustomRoutes;
