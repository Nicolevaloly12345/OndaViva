import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { AlertCircle, Cloud, Lock, Radio, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { OndaSonoraSVG } from './OndaSonoraSVG';

/**
 * Pantalla de inicio de sesión de la cabina de coordinación mediante Google Auth.
 * Permite acceder y sincronizar automáticamente la bitácora en Firebase.
 */
export const AuthScreen: React.FC = () => {
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  /** Inicia sesión con ventana emergente de Google y traduce códigos de error frecuentes */
  const handleGoogleSignIn = async () => {
    setError('');
    setCargando(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Cerraste la ventana de acceso antes de terminar. Inténtalo de nuevo.');
      } else if (code === 'auth/popup-blocked') {
        setError(
          'El navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes o abre la app en una pestaña nueva.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setError(
          `Este dominio (${window.location.hostname}) aún no está autorizado en Firebase. Agrégalo en Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else {
        setError('No fue posible iniciar sesión con Google. Inténtalo nuevamente.');
      }
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1120] onda-studio-grid text-white flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-800 bg-white text-slate-900 shadow-2xl grid grid-cols-1 md:grid-cols-12">
        {/* Panel izquierdo: Cabina Onda Viva con onda sonora animada */}
        <div className="md:col-span-6 flex flex-col justify-between bg-[#0B1120] onda-studio-grid p-7 sm:p-9 text-white relative overflow-hidden">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#F04E2A]">
              <Radio className="h-4 w-4" aria-hidden="true" />
              <span>Al aire · Emisora Digital Juvenil</span>
            </div>

            <div>
              <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-white leading-none">
                Onda Viva
              </h1>
              <p className="mt-2 text-base font-semibold text-slate-200">
                Bitácora de Relevos · Cabina de Coordinación
              </p>
            </div>

            <p className="text-sm leading-relaxed text-slate-300 max-w-md">
              Mantén la programación al aire dentro del horario tradicional (Lun–Vie 7:00 a. m.–5:00
              p. m. y Sáb 7:00 a. m.–12:00 p. m.), controla el descanso 3/3 y genera reportes en PDF y
              nómina para RR. HH.
            </p>
          </div>

          <div className="my-6 py-2">
            <OndaSonoraSVG variante="hero" className="h-20" />
          </div>

          <div className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-4 space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#F04E2A]">
              <Cloud className="h-3.5 w-3.5" />
              Sesión y respaldo en la nube
            </p>
            <p className="text-xs leading-relaxed text-slate-300">
              Tus relevos, parrilla y equipo quedan guardados automáticamente en tu cuenta de Google
              para entrar desde cualquier enlace o dispositivo sin volver a empezar.
            </p>
          </div>
        </div>

        {/* Panel derecho: Acceso persistente con Google */}
        <div className="md:col-span-6 p-7 sm:p-10 flex flex-col justify-center bg-white space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F04E2A]">
              Acceso a cabina
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold text-slate-900">
              Bienvenido/a coordinador/a
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Inicia sesión con tu cuenta de Google para abrir tu bitácora. Tu sesión quedará
              recordada aunque abras el enlace en otra pestaña, navegador o equipo.
            </p>
          </div>

          {/* Mensaje de error si falla la ventana emergente o el dominio no está autorizado */}
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={cargando}
            onClick={handleGoogleSignIn}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl bg-[#0B1120] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.31 0 3.25 2.69 1.28 6.61l3.66 2.84C5.8 6.89 8.64 5 12 5z"
              />
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.16-2-.09-5.73 3.71-8.7z"
              />
              <path
                fill="#FBBC05"
                d="M4.94 14.55c-.22-.66-.35-1.36-.35-2.05s.13-1.39.35-2.05L1.28 7.61C.47 9.22 0 11.06 0 12.5s.47 3.28 1.28 4.89l3.66-2.84z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.08.72-2.45 1.16-4.22 1.16-3.36 0-6.2-1.89-7.06-4.55l-3.66 2.84C3.25 21.31 7.31 24 12 24z"
              />
            </svg>
            {cargando ? 'Conectando con Google...' : 'Continuar con Google'}
          </button>

          <div className="space-y-2.5 border-t border-slate-200 pt-5 text-xs text-slate-600">
            <p className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Sin contraseñas extra: tu correo queda verificado y protegido.</span>
            </p>
            <p className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-[#F04E2A]" />
              <span>
                Si ya habías guardado datos antes en este navegador, se migrarán a la nube al entrar.
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
