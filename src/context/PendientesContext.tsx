import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import axios from 'axios';
import { MS_LOGIN_AUTH_HEADERS } from '../utils/msLoginAuth';

const API_HDR = {
  ...MS_LOGIN_AUTH_HEADERS,
  'Content-Type': 'application/json',
};
const URL_BASE = 'https://api.t-ickets.com/ms_login/api/v1';

interface PendientesCtx {
  pendientesCount: number;
  /** Devuelve cuántas compras pendientes hay (y actualiza el contador). */
  refreshPendientes: () => Promise<number>;
}

const PendientesContext = createContext<PendientesCtx>({
  pendientesCount: 0,
  refreshPendientes: async () => 0,
});

const getCedula = (): string => {
  try { return JSON.parse(localStorage.getItem('userData') || '{}')?.cedula ?? ''; }
  catch { return ''; }
};

export const PendientesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pendientesCount, setPendientesCount] = useState(0);
  const ultimoConteo = useRef(0);

  const refreshPendientes = useCallback(async () => {
    const cedula = getCedula();
    if (!cedula) return 0;
    try {
      const { data } = await axios.post(
        `${URL_BASE}/listarRegistros?estado=Pendiente&init=0&size=50`,
        { cedula },
        { headers: API_HDR }
      );
      const n = data.success ? (data.data ?? []).length : 0;
      ultimoConteo.current = n;
      setPendientesCount(n);
      return n;
    } catch {
      /* Sin conexión: se conserva el último conteo conocido en vez de
         asumir 0 (eso dejaba comprar aunque hubiera una pendiente). */
      return ultimoConteo.current;
    }
  }, []);

  return (
    <PendientesContext.Provider value={{ pendientesCount, refreshPendientes }}>
      {children}
    </PendientesContext.Provider>
  );
};

export const usePendientes = () => useContext(PendientesContext);
