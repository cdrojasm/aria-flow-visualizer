# Guion · Sesión 3 — Channel Manager y Manager

**Duración:** 120 min · **Audiencia:** Channel Managers, Managers, Release Managers · **Presentación:** `sesion-3-channel-manager-y-manager.html`

## Elenco
| Pestaña | Usuario | Para qué |
|---|---|---|
| A | Channel Manager | Segmentos, etapas, biblioteca, asistente, modelos |
| B | Manager | Operación inmediata, incidente, aprobaciones |

## Preparación
- [ ] Una **configuración de práctica** que se pueda editar sin riesgo (no la de producción).
- [ ] Canales «Canales digitales» y «Tarjetas» activos en Biblioteca → Canales.
- [ ] Un modus operandi bien redactado (ej. «Suplantación telefónica») con playbook voicebot → analista.
- [ ] Al menos dos modelos en el catálogo, uno activo, con métricas visibles.
- [ ] El asistente habilitado y respondiendo.

## Guion

### 0:00 · Diapositivas 1–2 · Dos roles (10 min)
**Dice:** «El Channel Manager cambia cómo piensa el agente; el Manager cambia cuánto trabaja y con qué recursos.»

### 0:10 · Diapositiva 3 · Demo: crear un segmento (10 min)
**Hace (A):** Configuración → selecciona la configuración de práctica → pestaña **Segmento**.
**Hace:** en «Canales digitales», **Agregar condición**: `amount` mayor que 3.000.000; **Agregar condición**: hora entre 0 y 5, combinadas con **Y (AND)**.
**Dice:** «Este es el segmento Digital nocturno de montos altos: aquí cae la alerta de Ana.»
**Señala:** el interruptor del segmento está deshabilitado para el Channel Manager: solo Manager o Release Manager lo encienden.

### 0:20 · Diapositivas 4–5 · Etapas y evaluación (15 min)
**Hace (A):** pestaña **Agente** → Canales digitales → recorre las etapas (Determinístico, Perfilamiento, Detector, Adversarial, Clasificación, Analista, Ejecutor).
**Hace:** abre **Visualizador de contrato JSON** y cambia el **modelo de lenguaje** de una sola etapa.
**Dice:** «Una etapa por versión, para poder atribuir el efecto.»
**Hace:** pestaña **Evaluación** → señala modelo del juez, intervalo de muestreo y prompt.

### 0:35 · Diapositiva 6 · Ejemplo de ajuste (5 min)
**Dice:** narra el caso de compras pequeñas escaladas y los cinco pasos. «Esto lo vamos a desplegar de verdad en la sesión 6.»
**Hace:** **Crear versión** con mensaje «v14 · rúbrica de dispositivos nuevos en Digital». Esta es la v14 del hilo.

### 0:40 · Diapositiva 7 · Biblioteca (10 min)
**Hace (A):** Biblioteca → Base de conocimiento → **Modus operandi** → abre «Suplantación telefónica».
**Señala:** taxonomía, descripción y **playbook**: método y respaldos.
**Dice:** «La descripción se indexa: si es vaga, el agente no la encuentra.»

### 0:50 · Diapositiva 8 · Asistente (10 min)
**Hace (A):** botón **Asistente ARIA** → **Nueva** conversación → pega:
> «Crea un modus operandi a partir de este reporte: el estafador llama haciéndose pasar por el banco, pide instalar una app de soporte remoto y luego hace una transferencia a una cuenta nueva.»

**Debe verse:** un borrador con puntos por completar. **Hace:** revisa el contenido y **confirma** (o rechaza y pide un ajuste).
**Dice:** «Nada se aplica sin su confirmación. Nunca pegue datos de clientes.»

### 1:00 · Diapositiva 9 · Modelos (5 min)
**Hace (A):** Modelos → Catálogo → señala el modelo activo, ROC-AUC y F1. No activa nada.

### 1:05 · Diapositivas 10–11 · Operación e incidente (20 min)
**Hace (B):** Configuración → **Operación (inmediata)**.
**Narra el incidente:** «Viernes 7 p. m., dos analistas faltan.»
**Hace:** reduce la **matriz de analistas** de la franja nocturna en 2 → **Guardar y aplicar**.
**Hace:** muestra los **slots de voicebot** y el **descarte de cola por monto**.
**Pregunta:** «¿Bajamos la llave de paso?» → No: enviaría más alertas a analistas.
**Hace:** abre el **historial de cambios** y muestra el registro. **Revierte** la matriz al valor original.

### 1:25 · Diapositiva 12 · Aprobaciones (10 min)
**Hace (B):** baja a **Solicitudes de despliegue** y aplica la lista de revisión de cinco puntos a la solicitud de la v14, sin aprobarla.

### 1:35 · Diapositiva 13 · Leer indicadores (5 min)
**Hace (A):** Monitor → **Indicadores de área**, rango **Mes**, filtro canal digital.

### 1:40 · Diapositiva 14 · Práctica (20 min)
Parejas Channel Manager / Manager hacen los ejercicios en la configuración de práctica.

## Plan B
| Si… | Entonces… |
|---|---|
| El asistente no responde («El chat no está disponible») | Mostrar la captura de la diapositiva 8 y explicar el flujo. |
| No hay modelo activo | Explicar con la captura y dejarlo para la sesión 4. |
| Guardar la versión falla la validación | Leer el mensaje en voz alta: es un buen ejemplo de la guarda del sistema. |
