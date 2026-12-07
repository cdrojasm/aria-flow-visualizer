# Guiones de demo — Programa de capacitación ARIA

Un guion por sesión, pensado para que quien presenta alterne **diapositiva → demo en vivo → diapositiva** sin improvisar. Cada guion trae:

- **Elenco**: qué usuarios (roles) se usan y en qué pestaña del navegador.
- **Preparación**: lo que debe existir en el ambiente antes de empezar.
- **Guion**: bloques con minuto, diapositiva, lo que se **dice**, lo que se **hace** en ARIA y lo que **debe verse**.
- **Plan B**: qué hacer si algo no aparece.

| Sesión | Guion | Presentación |
|---|---|---|
| 1 | [Plataforma Parte 1](sesion-1.md) | [../sesion-1-plataforma-parte-1.html](../sesion-1-plataforma-parte-1.html) |
| 2 | [Roles, Gobierno y Flujo](sesion-2.md) | [../sesion-2-roles-gobierno-flujo.html](../sesion-2-roles-gobierno-flujo.html) |
| 3 | [Channel Manager y Manager](sesion-3.md) | [../sesion-3-channel-manager-y-manager.html](../sesion-3-channel-manager-y-manager.html) |
| 4 | [Fraud Analyst, Ops y Data](sesion-4.md) | [../sesion-4-fraud-ops-data.html](../sesion-4-fraud-ops-data.html) |
| 5 | [Agente Optimizador](sesion-5.md) | [../sesion-5-agente-optimizador.html](../sesion-5-agente-optimizador.html) |
| 6 | [Configuración, Pruebas y Promoción](sesion-6.md) | [../sesion-6-configuracion-pruebas-promocion.html](../sesion-6-configuracion-pruebas-promocion.html) |
| 7 | [Rollbacks, Remarcación y Otros](sesion-7.md) | [../sesion-7-rollbacks-remarcacion-otros.html](../sesion-7-rollbacks-remarcacion-otros.html) |

Qué debe existir en el ambiente por sesión, qué recursos cargar para generar una prueba y qué documentación preparar: [PREPARACION_PRUEBAS.md](PREPARACION_PRUEBAS.md). La programación por hitos está en [PLAN_ACTIVIDADES.md](PLAN_ACTIVIDADES.md).

## El hilo conductor: una sola historia en las 7 sesiones

El demo es más convincente si las sesiones cuentan **la misma historia** de punta a punta, en vez de mostrar pantallas sueltas. Todos los datos son ficticios.

| Ancla | Qué es | Dónde aparece |
|---|---|---|
| **La alerta de Ana** | Transferencia digital nocturna de COP 4.850.000 a una cuenta inscrita hace 20 min, desde un dispositivo nuevo. | S1 (ARIA la analiza) → S4 (un analista la resuelve) → S7 (se remarca por contracargo) |
| **La versión v14 del segmento Digital** | Ajuste de la rúbrica de dispositivos nuevos. | S3 (se edita) → S6 (se prueba, aprueba y despliega) → S7 (se revierte a v13) |
| **La sesión del optimizador** | Meta: «Revisa si las alertas de Digital en la noche generan más falsos positivos». | S5 (se lanza, espera aprobación, da un veredicto) → S5 (release en shadow → canary) |
| **El viernes sin analistas** | Dos analistas faltan en el turno nocturno. | S3 (el Manager ajusta la matriz) → S4 (Ops lo detecta) |

## Elenco de usuarios de demo

En el ambiente local existen `capacitacion.<rol>@aria.test` para los 7 roles (`manager`, `channel_manager`, `release_manager`, `data_analyst`, `fraud_analyst`, `ops_analyst`, `fraud_reviewer`). La contraseña no se publica aquí.

Recomendación: un perfil de navegador (o ventana de incógnito) **por rol**, con la sesión ya iniciada antes de empezar. Cambiar de usuario en vivo cuesta tiempo y se ve mal.

## Antes de cualquier sesión

1. `make build && make run` en `frontend_mockup` y el stack del backend arriba en la red `aria-net`.
2. `http://localhost/health` responde 200 y el menú muestra **ARIA Agente · Operativo**.
3. La preparación específica de la sesión (ver cada guion) está lista.
4. Las presentaciones abiertas en otra pantalla; tecla **N** para ver estas notas resumidas.
