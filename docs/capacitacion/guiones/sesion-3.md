# Guion · Sesión 3 — Channel Manager y Manager

**Duración:** 120 min · **Audiencia:** Channel Managers, Managers, Release Managers · **Presentación:** `sesion-3-channel-manager-y-manager.html`

## Elenco
| Pestaña | Usuario | Para qué |
|---|---|---|
| A | Channel Manager | Segmentos, etapas, biblioteca, asistente, modelos |
| B | Manager | Operación inmediata, incidente, aprobaciones |

## Preparación
Todo esto lo deja listo el seed de capacitación (ver [PREPARACION_PRUEBAS.md](PREPARACION_PRUEBAS.md#cómo-se-carga-el-ambiente)):

- [ ] La configuración **«Capacitación · práctica»**: v1 **activa en producción** (la «v13» del hilo) con los segmentos Canales digitales y Tarjetas, y v2 con la rúbrica «Dispositivo nuevo o manipulado» en Canales digitales (la «v14»).
- [ ] La solicitud de despliegue **«v2 · rúbrica de dispositivos nuevos en Digital»** pendiente, con un test run terminado.
- [ ] Canales «Canales digitales» y «Tarjetas» activos en Biblioteca → Canales.
- [ ] El modus operandi «Suplantación telefónica (vishing)» con playbook voicebot → analista (más 4 modus operandi, 4 taxonomías, 5 flags y 6 casos similares).
- [ ] Los modelos `capacitacion-base` (activo) y `capacitacion-biocatch` (candidato) con ROC-AUC y F1.
- [ ] Un mes de histórico en el Monitor (alertas cerradas con decisión, analista y revisión de fraude).
- [ ] Matriz de analistas con 3 en la franja nocturna y voicebot habilitado.
- [ ] El asistente habilitado y respondiendo (verificado el 2026-12-07).
- [ ] Una configuración por pareja: «Capacitación · práctica · pareja 01» a «· pareja 10».
- [ ] Usuarios: `capacitacion.<rol>@aria.test` para quien presenta y `participante01`–`participante20@aria.test` para la práctica. La pareja N es participante 2N−1 (Channel Manager) y 2N (Manager). Contraseñas en `backend/datasets/capacitacion/credenciales.csv` (local, fuera de git): entregarlas en papel o por el canal interno, nunca por correo ni chat.

## Guion

### 0:00 · Diapositivas 1–2 · Dos roles (10 min)
**Dice:** «El Channel Manager cambia cómo piensa el agente; el Manager cambia cuánto trabaja y con qué recursos.»

### 0:10 · Diapositiva 3 · Demo: crear un segmento (10 min)
**Hace (A):** Configuración → selecciona la configuración de práctica → pestaña **Segmento**.
**Hace:** en «Canales digitales», abre el filtro: **tipo de evento** en `paymentRT`, `paymentNRT`, `login`, `registration`… Agrega una segunda condición con **Y (AND)**: **regla disparada** en una regla de transferencias.
**Dice:** «El filtro decide qué alertas atiende el segmento. Se arma con tipo de evento, punto de integración y regla disparada.»
**Ojo:** el filtro de segmento **no admite monto ni hora**. Esos criterios van en las rúbricas o en las reglas deterministas de cada etapa.
**Señala:** el interruptor del segmento está deshabilitado para el Channel Manager: solo Manager o Release Manager lo encienden.

### 0:20 · Diapositivas 4–5 · Etapas y evaluación (15 min)
**Hace (A):** pestaña **Agente** → Canales digitales → recorre las etapas (Determinístico, Perfilamiento, Detector, Adversarial, Clasificación, Analista, Ejecutor).
**Hace:** abre **Visualizador de contrato JSON** y cambia el **modelo de lenguaje** de una sola etapa.
**Dice:** «Una etapa por versión, para poder atribuir el efecto.»
**Hace:** pestaña **Evaluación** → señala modelo del juez, intervalo de muestreo y prompt.

### 0:35 · Diapositiva 6 · Ejemplo de ajuste (5 min)
**Dice:** narra el caso de compras pequeñas escaladas y los cinco pasos. «Esto lo vamos a desplegar de verdad en la sesión 6.»
**Hace:** abre la v2 de «Capacitación · práctica» y muestra la rúbrica «Dispositivo nuevo o manipulado». Esta es la «v14» del hilo: en el ambiente de capacitación se llama v2.

### 0:40 · Diapositiva 7 · Biblioteca (10 min)
**Hace (A):** Biblioteca → Base de conocimiento → **Modus operandi** → abre «Suplantación telefónica».
**Señala:** taxonomía, descripción y **playbook**: método y respaldos.
**Dice:** «La descripción se indexa: si es vaga, el agente no la encuentra.»

### 0:50 · Diapositiva 8 · Asistente (10 min)
**Hace (A):** botón **Asistente ARIA** → **Nueva** conversación → pega:
> «Crea un modus operandi a partir de este reporte: el estafador llama haciéndose pasar por el banco, pide instalar una app de soporte remoto y luego hace una transferencia a una cuenta nueva.»

**Debe verse:** un borrador con puntos por completar. **Debe verse:** el asistente propone la estructura (nombre, narrativa, señales, playbook) y debajo de su respuesta el botón **«Crear borrador de modus operandi desde este mensaje»**.
**Hace:** pulsa ese botón, revisa el borrador en el panel y **confirma** (o rechaza y pide un ajuste).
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
**Hace (B):** baja a **Solicitudes de despliegue** y aplica la lista de revisión de cinco puntos a la solicitud «v2 · rúbrica de dispositivos nuevos en Digital», sin aprobarla.

### 1:35 · Diapositiva 13 · Leer indicadores (5 min)
**Hace (A):** Monitor → **Indicadores de área**, rango **Mes**, filtro **segmento Canales digitales** (el filtro de canal usa los códigos del origen: GL, OM…).
**Debe verse:** procesado por ARIA ~74 %, tiempo medio de resolución ~55 s; en Indicadores generales, fraude no detectado ~10 % y falsos positivos ~1 %, marcados «en maduración» en los días recientes.

### 1:40 · Diapositiva 14 · Práctica (20 min)
Parejas Channel Manager / Manager hacen los ejercicios, cada una en su «Capacitación · práctica · pareja NN».
**Ojo:** la llave de paso y la matriz de analistas son globales. Si diez Managers las mueven a la vez, se pisan: pedir que cada pareja cambie y revierta en su turno, o que solo una lo haga en pantalla compartida.

## Plan B
| Si… | Entonces… |
|---|---|
| El asistente no responde («El chat no está disponible») | Mostrar la captura de la diapositiva 8 y explicar el flujo. |
| No hay modelo activo | Explicar con la captura y dejarlo para la sesión 4. |
| Guardar la versión falla la validación | Leer el mensaje en voz alta: es un buen ejemplo de la guarda del sistema. |
