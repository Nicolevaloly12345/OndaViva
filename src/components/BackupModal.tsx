import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BackupData,
  MotivoPersonalizado,
  Presentador,
  Programa,
  Relevo,
} from '../types/bitacora';
import { parsearBackupJSON } from '../utils/relevoLogic';
import { toISODateLocal } from '../utils/dateUtils';

/** Propiedades del modal de copia de seguridad y restauración */
interface BackupModalProps {
  abierto: boolean;
  presentadores: Presentador[];
  programas: Programa[];
  relevos: Relevo[];
  motivosPersonalizados?: MotivoPersonalizado[];
  onRestaurarBackup: (backup: BackupData) => void;
  onSolicitarEmpezarDeCero: () => void;
  onSolicitarCargarEjemplo: () => void;
  onCerrar: () => void;
}

/**
 * Modal de respaldo de datos: permite exportar un archivo JSON completo,
 * restaurar una copia previa o reiniciar la bitácora.
 */
export const BackupModal: React.FC<BackupModalProps> = ({
  abierto,
  presentadores,
  programas,
  relevos,
  motivosPersonalizados = [],
  onRestaurarBackup,
  onSolicitarEmpezarDeCero,
  onSolicitarCargarEjemplo,
  onCerrar,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [errorArchivo, setErrorArchivo] = useState('');
  const [archivoListo, setArchivoListo] = useState<BackupData | null>(null);

  if (!abierto) return null;

  /** Serializa presentadores, programas, relevos y motivos personalizados a un JSON descargable */
  const handleDescargarBackup = () => {
    const payload: BackupData = {
      version: 1,
      app: 'Onda Viva - Bitácora de Relevos',
      exportedAt: new Date().toISOString(),
      presentadores,
      programas,
      relevos,
      motivosPersonalizados,
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `onda-viva-respaldo-${toISODateLocal(new Date())}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  /** Lee y valida la estructura de un archivo .json seleccionado por la coordinación */
  const handleSeleccionarArchivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorArchivo('');
    setArchivoListo(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const texto = await file.text();
      const data = parsearBackupJSON(texto);
      setArchivoListo(data);
    } catch (err) {
      setErrorArchivo(
        err instanceof Error
          ? err.message
          : 'No se pudo leer el archivo de respaldo.'
      );
    }
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-400">
              Respaldo y reinicio
            </p>
            <h2 id="backup-modal-title" className="font-display text-2xl font-bold">
              Copia de seguridad y datos
            </h2>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Cerrar ventana"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Exportar copia de seguridad */}
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="text-sm font-bold text-slate-900">
              1. Descargar copia de seguridad
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Guarda todos los relevos ({relevos.length}), presentadores ({presentadores.length}) y
              programas ({programas.length}) en un archivo JSON para abrirlo en otro computador.
            </p>
            <button
              type="button"
              onClick={handleDescargarBackup}
              className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <Download className="h-4 w-4" />
              Descargar respaldo (.json)
            </button>
          </div>

          {/* Restaurar copia de seguridad */}
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="text-sm font-bold text-slate-900">
              2. Restaurar desde archivo
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Carga un archivo .json generado previamente para recuperar tu bitácora completa.
            </p>
            <input
              ref={inputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleSeleccionarArchivo}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" />
              Seleccionar archivo .json
            </button>

            {errorArchivo && (
              <p className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 border border-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {errorArchivo}
              </p>
            )}

            {archivoListo && (
              <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <p className="font-semibold">
                  Archivo válido: {archivoListo.relevos.length} relevos,{' '}
                  {archivoListo.presentadores.length} presentadores y{' '}
                  {archivoListo.programas.length} programas.
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onRestaurarBackup(archivoListo);
                      setArchivoListo(null);
                      onCerrar();
                    }}
                    className="rounded-md bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                  >
                    Confirmar restauración
                  </button>
                  <button
                    type="button"
                    onClick={() => setArchivoListo(null)}
                    className="rounded-md border border-emerald-300 bg-white px-3 py-1.5 font-medium text-emerald-900"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Empezar de cero o recargar ejemplo */}
          <div className="rounded-xl border border-red-200 bg-red-50/40 p-4">
            <h3 className="text-sm font-bold text-slate-900">
              3. Empezar de cero o cargar datos de prueba
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Borra todos los relevos de ejemplo para iniciar tu propia bitácora limpia, o vuelve a
              cargar los datos de demostración si estás haciendo pruebas.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onCerrar();
                  onSolicitarEmpezarDeCero();
                }}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700"
              >
                <Trash2 className="h-4 w-4" />
                Borrar todos los relevos (empezar de cero)
              </button>
              <button
                type="button"
                onClick={() => {
                  onCerrar();
                  onSolicitarCargarEjemplo();
                }}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4" />
                Restaurar datos de ejemplo
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
