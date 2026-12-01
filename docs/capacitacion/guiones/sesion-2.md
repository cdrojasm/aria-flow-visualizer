# Guion · Sesión 2 — Roles, Gobierno y Flujo de Trabajo

**Duración:** 90 min · **Audiencia:** todos los roles · **Presentación:** `sesion-2-roles-gobierno-flujo.html`

## Elenco
| Pestaña | Usuario | Para qué |
|---|---|---|
| A | Channel Manager | Configuración vista por quien dirige |
| B | Manager | Configuración vista por quien gobierna; Operación inmediata |
| C | Release Manager | Panel de solicitudes de despliegue |

## Preparación
- [ ] Existe una **solicitud de despliegue pendiente** (la de la v14 del segmento Digital) creada por el Channel Manager, con título y motivo legibles.
- [ ] Hay al menos un cambio en el **historial de Operación** hecho hoy.
- [ ] El esquema tiene un **borrador** con un campo nuevo (por ejemplo `device_id`) para mostrar el ciclo.

## Guion

### 0:00 · Diapositivas 1–3 · Los siete roles (20 min)
**Dice:** cada rol con su verbo; la octava tarjeta es ARIA: «propone, nunca se autopromueve».
**Dinámica:** cada participante dice su rol y su verbo.
**Dice sobre la matriz:** «Ver un módulo no es poder hacer todo en él.»

### 0:20 · Diapositiva 4 · Demo: el mismo módulo, distinto rol (5 min)
**Hace:** abre **Configuración** en las pestañas A y B, lado a lado.
**Debe verse:** el Channel Manager ve *Segmento · Agente · Evaluación · Optimizador*; el Manager ve además *General, Infraestructura, Operación (inmediata), Asistente y optimizador, Test, Esquema*.

### 0:25 · Diapositiva 5 · Nadie decide solo (5 min)
**Dice:** «Quien solicita no aprueba. Quien opera no amplía presupuestos. El agente nunca despliega.»

### 0:30 · Diapositivas 6–7 · Dos tipos de cambio (10 min)
**Hace (pestaña B):** Configuración → **Operación (inmediata)**. Lee el aviso «Se aplica de inmediato a toda la operación».
**Hace:** señala Maduración del fraude, **Llave de paso a producción** y Estado del agente. **No cambia nada.**
**Dice:** «Esto es inmediato. Lo que cambia el criterio del agente va por versión y aprobación.»

### 0:40 · Diapositivas 8–9 · Ciclo de vida y aprobación (15 min)
**Hace (pestaña A):** pasa el mouse sobre **Ver ciclo de versionado** (es un tooltip) y lee los cuatro pasos.
**Hace (pestaña C):** baja a **Solicitudes de despliegue** y abre la solicitud de la v14.
**Debe verse:** versión pedida, versión en producción, solicitante y estado pendiente.
**Dice:** «El Release Manager no es quien la pidió. Si la producción cambia mientras espera, ARIA la refresca.»
**No aprueba todavía:** se aprueba en vivo en la sesión 6.

### 0:55 · Diapositiva 10 · Esquema (5 min)
**Hace (pestaña B):** Configuración → **Esquema** → muestra el borrador con `device_id`. Señala *Campos esenciales, Propuestas, Por revisar, Importar CSV*.

### 1:00 · Diapositivas 11–13 · Flujo entre roles y trazabilidad (15 min)
**Dice:** narra «Un día en ARIA» y el caso de la suplantación telefónica.
**Dinámica:** cinco voluntarios, cada uno un rol; dicen qué harían y en qué pantalla.
**Hace (pestaña B):** muestra el grafo de versiones y el historial de Operación.

### 1:15 · Diapositiva 14 · Práctica «¿a quién le toca?» (15 min)
Leer cada situación; el grupo responde. Respuestas en las notas (tecla N).

## Plan B
| Si… | Entonces… |
|---|---|
| No hay solicitud pendiente | Mostrar una aprobada y explicar el ciclo con la captura de la diapositiva 9. |
| El tooltip del ciclo no aparece | Leer los cuatro pasos de la diapositiva 8. |
