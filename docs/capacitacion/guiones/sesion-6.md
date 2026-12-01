# Guion · Sesión 6 — Configuración, Pruebas y Promoción a Prod

**Duración:** 120 min · **Audiencia:** Channel Managers, Managers, Release Managers · **Presentación:** `sesion-6-configuracion-pruebas-promocion.html`

## Elenco
| Pestaña | Usuario | Para qué |
|---|---|---|
| A | Channel Manager | Probar la v14 y solicitar su despliegue |
| B | Release Manager | Devolver, aprobar y abrir tráfico |
| C | Ops Analyst | Confirmar que la operación sigue sana |

## Preparación
- [ ] La **v14** del segmento Digital existe (creada en la sesión 3) y la **v13** está en producción.
- [ ] Un **dataset pequeño** (10–20 alertas maduras del segmento Digital) para que el test run termine en minutos.
- [ ] Un test run de la **v13** sobre ese mismo dataset, ya terminado, para comparar.
- [ ] Llave de paso en un valor conocido (por ejemplo 25 %) para subirla un escalón.

## Guion

### 0:00 · Diapositivas 1–3 · Estructura y versiones (20 min)
**Hace (B):** Configuración → recorre una vez cada pestaña con la tabla de la diapositiva 2 al lado.
**Hace:** muestra el **grafo de versiones**: v13 activa, v14 probada o borrador.

### 0:20 · Diapositivas 4–6 · Probar la v14 (25 min)
**Hace (A):** Testing → **Nueva prueba** → Dataset → elige el dataset pequeño → configuración v14 → **Iniciar prueba**.
**Mientras corre:** explica las tres fuentes (Dataset, Formulario, Generador).
**Hace:** abre el run → **Pipeline** de un caso: etapas y tiempos; datos de la alerta y JSON.

### 0:45 · Diapositiva 7 · Comparar v13 contra v14 (10 min)
**Hace (A):** abre los dos runs lado a lado. Recorre la tabla: ¿decide mejor?, ¿escala más?, ¿cuesta más?, ¿por qué cambió un caso?

### 0:55 · Diapositiva 8 · Solicitar (10 min)
**Hace (A):** Configuración → v14 → **Desplegar a producción** → **Programar despliegue** a 30 minutos → título «v14 · rúbrica de dispositivos nuevos en Digital» y motivo con la evidencia del test → escribe **CONFIRMAR**.
**Señala:** si se elige una hora a menos de 30 minutos, el sistema lo rechaza.

### 1:05 · Diapositiva 9 · Aprobar (10 min)
**Hace (B):** Solicitudes de despliegue → busca «v14» → **devuelve** con la observación:
> «Falta un test sobre alertas del canal presencial, que también caen en este segmento por el filtro de monto.»

**Hace (A):** corre el test faltante (o lo simula) y vuelve a solicitar.
**Hace (B):** **Aprobar y desplegar**.

### 1:15 · Diapositiva 10 · Abrir tráfico (5 min)
**Hace (B como Manager, o con un Manager):** Operación → **Llave de paso** de 25 % a 50 % → confirma.
**Hace (C):** Dashboard → muestra que las alertas en proceso por ARIA suben y el SLA se sostiene.

### 1:20 · Diapositivas 11–13 · Checklist, práctica y cierre (40 min)
Parejas con roles cruzados; luego invierten los roles.
**Cierre:** «Mañana la v14 sube las escaladas… ¿qué hacemos?» → sesión 7.

## Plan B
| Si… | Entonces… |
|---|---|
| El test run tarda demasiado | Usar el run preparado de la v14 y seguir. |
| «Corre al menos un test en Testing antes de desplegar» | Es la guarda funcionando: correr el test y volver. |
| La migración programada no llega dentro de la clase | Mostrar la solicitud aprobada y volver al final para ver la activación. |
