import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

/** Estado interno del capturador de errores de React */
interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Límite de error global que evita pantallas en blanco si falla la sincronización
 * o ocurre una excepción de renderizado, ofreciendo recargar la aplicación.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  /** Actualiza el estado para mostrar la tarjeta de recuperación ante un error */
  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Ocurrió un error inesperado al cargar la bitácora.',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B1120] flex items-center justify-center p-6 text-slate-900">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 shrink-0 text-[#F04E2A]" />
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  No se pudo sincronizar la sesión
                </h1>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Hubo un problema al conectar con la base de datos en la nube. Recarga la página para
                  intentarlo de nuevo.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#0B1120] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <RotateCcw className="h-4 w-4" />
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
