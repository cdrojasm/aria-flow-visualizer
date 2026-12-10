import { CapabilityInfo } from "@/components/aria/CapabilityInfo";

/* Ayuda de cada ajuste de "Asistente y optimizador". Describe lo que hace hoy
   el backend (aria-api) con el valor, no lo que sugiere su nombre: si cambia el
   código que lo consume, hay que actualizar su texto aquí. */
export type SettingHelp = {
  /** Una línea, siempre visible junto al control. */
  hint: string;
  /** Qué hace. */
  does: string;
  /** Efecto de subirlo (o de encenderlo). */
  up?: string;
  /** Efecto de bajarlo (o de apagarlo). */
  down?: string;
  /** Costo, tiempo de respuesta y calidad. */
  tradeoff?: string;
  /** Solo cuando el código lo justifica. */
  recommended?: string;
  /** El nombre del ajuste promete algo que el sistema no hace. */
  warning?: string;
};

const PER_DATASET = "Un dataset con muestreo propio usa su configuración y no la de este panel.";

export const SETTING_HELP = {
  // Asistente
  assistant_chat_llm: {
    hint: "Modelo que redacta las respuestas del chat de ARIA.",
    does: "Si eliges uno, reemplaza al de la versión activa y al por defecto. Vacío: se usa el de la versión activa o, si no tiene, el por defecto. El cambio puede tardar unos 30 segundos.",
    tradeoff:
      "Cada mensaje del chat llama a este modelo: uno más capaz suele costar más y responder más lento.",
  },
  agent_drafts_llm: {
    hint: "Modelo que genera los borradores que le pides al asistente.",
    does: "Se usa al generar borradores (configuración, listas, taxonomía, modus operandi, prompts y similares). Si eliges uno, reemplaza al de la versión activa y al por defecto. El cambio puede tardar unos 30 segundos.",
    tradeoff:
      "Un modelo más capaz suele dar borradores que requieren menos correcciones, a mayor costo y tiempo por borrador.",
  },
  assistant_enabled: {
    hint: "Interruptor general del chat y los borradores del asistente.",
    does: "Controla si se puede usar el asistente.",
    up: "Se pueden crear sesiones, enviar mensajes y generar borradores.",
    down: "Se rechazan sesiones, mensajes y borradores nuevos; las sesiones activas del asistente quedan en pausa en su siguiente paso.",
    tradeoff: "Apagado no genera costo de modelo por el asistente.",
  },
  assistant_max_message_chars: {
    hint: "Largo máximo de lo que escribes y de lo que ARIA responde.",
    does: "Limita cada mensaje del chat y el texto de origen de un borrador (si lo supera, se rechaza). Las respuestas de ARIA más largas se cortan al guardarlas.",
    up: "Permite pegar más contexto; cada llamada puede consumir más tokens.",
    down: "Ahorra tokens de entrada, pero las respuestas largas quedan truncadas: el modelo igual las genera completas, así que no ahorra salida.",
  },
  assistant_max_messages_per_session: {
    hint: "Cuenta tus mensajes y las respuestas: 100 son unas 50 preguntas.",
    does: "Al llegar al límite la sesión no admite más mensajes y hay que abrir otra.",
    up: "Conversaciones más largas, con más historial acumulado por sesión.",
    down: "Obliga a abrir sesiones nuevas más seguido y se pierde la continuidad.",
  },
  max_sessions_per_user: {
    hint: "Sesiones abiertas por persona; incluye las del optimizador.",
    does: "Cuenta las sesiones en borrador, activas, en pausa o esperando al usuario o una aprobación, tanto del asistente como del optimizador. Con el cupo lleno no se puede crear otra.",
    up: "Cada persona puede tener más trabajos abiertos a la vez.",
    down: "Hay que cerrar sesiones antes de abrir otras. No cierra las que ya existen.",
  },
  chat_retention_days: {
    hint: "Días que se guardan mensajes, resúmenes y aprendizajes del chat.",
    does: "Cada registro recibe su fecha de vencimiento al guardarse y la base de datos lo borra después (el borrado no es instantáneo).",
    up: "Más historial disponible y más almacenamiento de conversaciones.",
    down: "Se borran antes. Solo aplica a lo que se guarde desde ahora: lo ya guardado conserva su fecha.",
  },
  // Optimizador
  optimizer_llm: {
    hint: "Modelo que usan los especialistas del optimizador.",
    does: "Genera las propuestas de cada candidato. Si eliges uno, reemplaza al de la versión activa y al por defecto. El cambio puede tardar unos 30 segundos.",
    tradeoff:
      "Un modelo más capaz puede proponer mejores candidatos, con más costo y tiempo en cada iteración.",
  },
  optimizer_enabled: {
    hint: "Interruptor general del optimizador.",
    does: "Controla si se pueden crear y correr sesiones de optimización.",
    up: "Se pueden crear e iniciar sesiones.",
    down: "No se crean ni se inician sesiones; las activas quedan en pausa en su siguiente paso.",
    tradeoff: "Encendido habilita llamadas a modelos y entrenamientos.",
  },
  optimizer_budget_renewal_requires_approval: {
    hint: "Solo informativo: apagarlo no cambia nada.",
    does: "Ningún proceso lo usa para decidir; el asistente solo puede leer su valor. Una sesión sin presupuesto siempre se detiene a esperar la aprobación de una persona.",
    warning: "Solo informativo.",
  },
  optimizer_stop_on_critical_failure: {
    hint: "Pausa la sesión y te avisa cuando un candidato falla.",
    does: "Ante un fallo no reintentable, uno que requiere aprobación o demasiados reintentos seguidos, la sesión queda esperando tu decisión.",
    up: "Los fallos se atienden antes de seguir gastando.",
    down: "Un fallo no detiene la sesión, que sigue hasta que la paren los candidatos, la falta de mejora o el presupuesto; los reintentos máximos dejan de aplicar.",
    recommended: "Encendido (valor por defecto): apagado, una falla repetida sigue consumiendo.",
  },
  optimizer_max_concurrent_sessions: {
    hint: "Sesiones de optimización activas a la vez en toda la instalación.",
    does: "Con el cupo lleno no se puede crear ni iniciar otra sesión.",
    up: "Más personas optimizan a la vez, con más carga simultánea de modelos y cómputo.",
    down: "Menos carga; las demás deben esperar. Si queda por debajo de las sesiones ya activas, ninguna avanza hasta cancelar alguna o volver a subirlo.",
    recommended: "2, el tope acordado en el sistema.",
  },
  optimizer_max_concurrent_runs: {
    hint: "Candidatos ejecutándose a la vez, sumando todas las sesiones.",
    does: "Si no hay cupo, los candidatos siguientes esperan.",
    up: "Las sesiones terminan antes, con picos más altos de consumo del modelo y cómputo.",
    down: "Menos presión sobre los servicios; las sesiones tardan más.",
    recommended: "6, el tope acordado: alcanza para 2 sesiones con 3 experimentos cada una.",
  },
  optimizer_max_parallel_experiments: {
    hint: "Candidatos que una sola sesión prueba al mismo tiempo.",
    does: "Está limitado además por las ejecuciones concurrentes de toda la instalación.",
    up: "La sesión avanza más rápido, pero una decisión de parar llega con más candidatos ya lanzados.",
    down: "Más lento y secuencial; con 1 prueba de a un candidato.",
    recommended: "3, el tope acordado en el sistema.",
  },
  optimizer_max_candidates_per_session: {
    hint: "Candidatos que prueba una sesión antes de pedirte permiso.",
    does: "Al llegar al límite la sesión se detiene y espera; puedes aprobar de 1 a 20 candidatos más.",
    up: "Explora más opciones, con más costo y duración.",
    down: "Sesiones más cortas y baratas, con menos posibilidades de encontrar una mejora.",
    tradeoff:
      "Junto con la parada por falta de mejora, es lo que hoy limita de verdad el gasto de una sesión.",
  },
  optimizer_session_budget_ceiling_tokens: {
    hint: "Atención: no cuenta tokens reales; cada candidato suma 1.",
    does: "La sesión suma 1 por candidato y se detiene si llega al tope. Es también el máximo que se puede aprobar como presupuesto. El consumo real del modelo no se registra.",
    up: "Con valores grandes no tiene efecto práctico.",
    down: "Solo frena si queda en el orden del número de candidatos (por ejemplo, 5 detiene tras 5).",
    warning: "No limita el gasto en tokens. Para controlar el costo usa los candidatos por sesión.",
  },
  optimizer_session_budget_ceiling_usd: {
    hint: "Atención: no mide dinero gastado; no limita el costo.",
    does: "El tope se guarda en millonésimas de USD y cada candidato suma solo una. Es también el máximo que se puede aprobar como presupuesto.",
    up: "Sin efecto práctico.",
    down: "Aun el mínimo, 0.01 USD, permite 10 000 candidatos.",
    warning: "No limita el gasto real. Para controlar el costo usa los candidatos por sesión.",
  },
  optimizer_session_budget_ceiling_seconds: {
    hint: "Atención: no mide tiempo; una sesión no se corta por duración.",
    does: "Cada candidato suma 1, no los segundos transcurridos. Además limita cuánto espera un candidato a que entrene un modelo (como máximo 180 s).",
    up: "Por encima de 180 no cambia la espera del entrenamiento.",
    down: "Por debajo de 180 acorta la espera del entrenamiento, y si es menor que el número de candidatos detiene la sesión antes.",
    warning: "No es una duración máxima de sesión.",
  },
  optimizer_max_budget_renewals: {
    hint: "Atención: las aprobaciones desde esta aplicación no lo respetan.",
    does: "Solo limita la renovación de presupuesto hecha directamente por API (con 0 se rechaza). El botón de aprobar presupuesto de una sesión bloqueada no revisa este número.",
    warning: "No limita cuántas veces puedes aprobar más presupuesto en pantalla.",
  },
  optimizer_iterations_without_improvement: {
    hint: "Candidatos seguidos sin mejorar antes de detenerse.",
    does: "Un candidato mejora solo si supera el mejor recall anterior respetando el piso de precisión. Al llegar al número, la sesión queda esperando tu decisión.",
    up: "Insiste más: puede encontrar mejoras tardías, con más costo.",
    down: "Corta antes y ahorra, pero puede parar justo antes de una mejora.",
  },
  optimizer_max_retryable_failures: {
    hint: "Reintentos seguidos ante fallos temporales antes de parar.",
    does: "Cada reintento es un candidato más. Solo aplica si está encendido detener ante fallo crítico.",
    up: "Tolera mejor las caídas pasajeras, gastando más en reintentos.",
    down: "Para antes; con 0 se detiene en el primer fallo reintentable.",
  },
  // Objetivo
  objective_precision_floor: {
    hint: "Precisión mínima (0 a 1) para aceptar un candidato.",
    does: "Se copia a una versión nueva del objetivo. Los candidatos con menor precisión se rechazan. Con 0 no se puede crear el objetivo.",
    up: "Menos falsos positivos aceptados, pero más candidatos rechazados y menos margen para ganar recall.",
    down: "Acepta candidatos que detectan más a cambio de más falsos positivos.",
  },
  objective_minimum_support_per_segment: {
    hint: "Casos mínimos para evaluar un candidato (nunca menos de 30).",
    does: "Se copia al objetivo como mínimo de casos de la evaluación y de cada segmento protegido. El objetivo que se crea hoy no define segmentos protegidos, así que en la práctica actúa como mínimo global.",
    up: "Cifras más confiables, pero las muestras pequeñas se rechazan.",
    down: "Acepta muestras más pequeñas, con cifras más ruidosas. Por debajo de 30 se usa 30.",
    recommended: "30 o más: los valores menores se elevan a 30.",
  },
  objective_minimum_count_to_publish_aggregates: {
    hint: "Casos mínimos para mostrar métricas agregadas (nunca menos de 30).",
    does: "Por debajo no se publican las métricas del candidato y la evaluación no se aprueba.",
    up: "Más privacidad y estabilidad; exige muestras más grandes.",
    down: "Por debajo de 30 no cambia nada.",
    recommended: "30 o más: los valores menores, incluido el 20 por defecto, se elevan a 30.",
  },
  objective_minimum_mature_alert_coverage_pct: {
    hint: "Porcentaje de alertas evaluadas que debe tener etiqueta madura.",
    does: "Si la muestra tiene menos alertas con resultado definitivo que este porcentaje, el candidato no se aprueba.",
    up: "Conclusiones más sólidas; más evaluaciones rechazadas por falta de etiquetas.",
    down: "Permite concluir con más casos sin resolver.",
  },
  // Muestreo
  sampler_enabled: {
    hint: "Activa los disparadores automáticos y la creación manual de aquí.",
    does: `Es el interruptor del muestreo global. ${PER_DATASET}`,
    up: "Se evalúan los disparadores una vez al día (04:15, hora de Bogotá) y puedes crear muestras.",
    down: "No se generan muestras globales automáticas ni desde este panel; la vista previa sigue disponible.",
  },
  sampler_period_trigger_enabled: {
    hint: "Crea una muestra cada cierto número de días.",
    does: "En la revisión diaria dispara si nunca hubo muestra o si ya pasó el intervalo.",
    up: "Muestras con calendario regular.",
    down: "Solo muestrea por los otros disparadores o a mano.",
  },
  sampler_volume_trigger_enabled: {
    hint: "Muestrea al acumular etiquetas nuevas desde la última muestra.",
    does: "Cuenta alertas maduras marcadas desde el día de la última muestra y compara con el volumen. Necesita una muestra previa.",
    up: "Reacciona a la llegada de resultados nuevos. Como una etiqueta tarda en madurar (días de maduración de Operación), poco después de una muestra la cuenta es cero.",
    down: "El volumen de etiquetas no genera muestras.",
  },
  sampler_statistical_trigger_enabled: {
    hint: "Muestrea cuando cambia la mezcla de alertas por estrato.",
    does: "Compara con el índice PSI el reparto por estrato de las alertas actuales contra el de la última muestra. Necesita una muestra previa.",
    up: "Detecta cambios en la población. Revisa el umbral: con 0 dispara siempre.",
    down: "Los cambios en la población no generan muestras.",
  },
  sampler_period_trigger_interval_days: {
    hint: "Días entre muestras periódicas.",
    does: "Solo aplica con el disparador por periodo. El enfriamiento manda si es mayor.",
    up: "Menos muestras y menos datos nuevos para optimizar.",
    down: "Datos más frescos y más muestras, que rotan antes las retenidas.",
  },
  sampler_statistical_trigger_threshold: {
    hint: "PSI mínimo para disparar; con 0 dispara siempre.",
    does: "Solo aplica con el disparador estadístico. La referencia es la muestra anterior, así que el sobremuestreo de fraude también aparece como cambio.",
    up: "Solo dispara ante cambios grandes en la mezcla.",
    down: "Dispara ante cambios pequeños; en 0, en cada revisión fuera del enfriamiento.",
    recommended: "Mayor que 0 si enciendes el disparador estadístico.",
  },
  sampler_cooldown_days: {
    hint: "Días mínimos entre dos muestras automáticas.",
    does: "Mientras no pasen, ningún disparador actúa. No bloquea la creación manual.",
    up: "Evita muestras seguidas; puede retrasar el periódico.",
    down: "Permite muestras más seguidas; con 0 no hay espera.",
    recommended: "No mayor que el intervalo periódico, o el intervalo no se cumple.",
  },
  sampler_period_days: {
    hint: "Cuántos días de alertas entran a la muestra.",
    does: "La ventana termina hace tantos días como la maduración configurada en Operación, para que los resultados ya sean definitivos.",
    up: "Más casos y fraudes, mezclando comportamiento más antiguo. Si la ventana supera 20 000 alertas fallan la vista previa y los disparadores; sobre 100 000, la creación.",
    down: "Datos más recientes pero menos casos; puede no alcanzar los mínimos del objetivo.",
  },
  sampler_volume_threshold: {
    hint: "Etiquetas nuevas que disparan una muestra (útil hasta 20 000).",
    does: "Solo aplica con el disparador por volumen.",
    up: "Menos muestras. Sobre 20 000 nunca dispara, porque la revisión no lee más alertas.",
    down: "Muestras más frecuentes.",
  },
  sampler_error_margin_pct: {
    hint: "Menor margen produce una muestra más grande.",
    does: "Junto con la confianza fija el tamaño. Con población grande y 95 %: 5 % son unas 385 alertas, 3 % unas 1 067 y 1 % unas 9 604. Nunca supera las alertas elegibles.",
    up: "Muestra más pequeña: más barata de evaluar y menos precisa.",
    down: "Muestra más grande: mediciones más estables, más costo y tiempo por candidato.",
  },
  sampler_confidence_pct: {
    hint: "Solo hay tres niveles: menos de 90, de 90 a 95 y 95 o más.",
    does: "Junto con el margen de error fija el tamaño de la muestra.",
    up: "Desde 95 el tamaño no cambia más: 99 produce lo mismo que 95.",
    down: "De 90 a 94.9 la muestra es cerca de 30 % menor; bajo 90, cerca de 74 % menor que con 95.",
    recommended: "95: subirlo más no tiene efecto.",
  },
  sampler_minimum_per_stratum: {
    hint: "Cupo mínimo por estrato, sin garantía si la muestra queda chica.",
    does: "Cada estrato aporta al menos este número (o los que tenga), pero al final la muestra se recorta al azar a su tamaño total.",
    up: "Favorece a los estratos pequeños; si la suma de mínimos supera el tamaño, el recorte los deja sin garantía.",
    down: "El reparto se acerca a la proporción real de la población.",
    recommended: "Que estratos × mínimo no supere el tamaño estimado en la vista previa.",
  },
  sampler_fraud_oversampling_ratio: {
    hint: "Objetivo fraude : no fraude. Con 1 no se sobremuestrea.",
    does: "Con un valor r mayor que 1 busca que cerca de r de cada r+1 casos sean fraude (2 apunta a dos tercios). El recorte final y los fraudes disponibles suelen dejarlo por debajo.",
    up: "Más ejemplos de fraude, pero la mezcla se aleja de la real y la precisión medida puede verse optimista.",
    down: "En 1 se respeta el reparto por estratos.",
  },
  sampler_train_proportion: {
    hint: "Fracción para entrenar. Las tres proporciones suman 1.",
    does: "Cada alerta se asigna a una partición según la semilla, así que los tamaños son aproximados.",
    up: "Más datos para entrenar y menos para validar y medir.",
    down: "Entrenamiento más débil, medición más estable.",
  },
  sampler_validation_proportion: {
    hint: "Fracción para validar. Las tres proporciones suman 1.",
    does: "Reserva casos para la partición de validación.",
    up: "Ajustes más estables, con menos datos para entrenar o medir.",
    down: "Más datos para lo demás, con validación más ruidosa.",
  },
  sampler_test_proportion: {
    hint: "Fracción reservada para medir; se reparte entre test y final.",
    does: "La mitad es test (calibración) y la otra mitad final (evaluación definitiva). Con 0.2 quedan 10 % y 10 %.",
    up: "Evaluación final más confiable, con menos datos para entrenar.",
    down: "La partición final puede quedar bajo el mínimo del objetivo y la evaluación falla.",
  },
  sampler_max_retained_samples: {
    hint: "Muestras globales que se conservan; las más viejas se borran.",
    does: "Al crear una muestra se eliminan las que sobren, con sus datasets.",
    up: "Más historia para comparar y más almacenamiento.",
    down: "En la siguiente creación se borran las que excedan el nuevo número.",
  },
  sampler_compatible_schema_versions: {
    hint: "Números de versión, uno por línea. Vacío: la versión activa.",
    does: "Definen qué campos puedes elegir y qué alertas entran al crear la muestra. La vista previa no filtra por versión y puede contar más.",
    up: "Más versiones: más historia disponible, siempre que sus campos sean comparables.",
    down: "Menos versiones: datos más homogéneos y menos casos.",
  },
  sampler_strata: {
    hint: "Campos que forman los estratos; elige al menos uno para crear muestras.",
    does: "Solo definen cómo se reparte la muestra, no qué columnas guarda: el dataset incluye los campos no sensibles del esquema, sin etiquetas.",
    up: "Más campos crean más estratos y más pequeños; el mínimo por estrato pesa más.",
    down: "Pocos estratos: reparto más simple y cercano a la población.",
  },
  sampler_seed_policy: {
    hint: "Cómo se elige el azar de una muestra nueva.",
    does: "Fija: la semilla sale de la configuración y las fechas, y la selección se puede reproducir. Aleatoria: cada muestra nueva usa una semilla distinta. En ambos casos, repetir el mismo día con la misma configuración devuelve la muestra existente.",
    recommended: "Fija (valor por defecto) si necesitas reproducir resultados.",
  },
  initial_mark_field: {
    hint: "Marca con la que llegó la alerta; se excluye del entrenamiento.",
    does: "No filtra la muestra: se declara para que el modelo no aprenda de ella.",
  },
  initial_marking_date_field: {
    hint: "Fecha de esa primera marca; debe ser distinta de la última.",
    does: "No filtra la muestra: se declara para excluirla de las variables del modelo.",
  },
  target_field: {
    hint: "Campo con el resultado definitivo: fraude o no fraude.",
    does: "Es lo que se aprende y se mide. Solo entran alertas cuyo valor tenga equivalencia.",
  },
  marking_date_field: {
    hint: "Fecha de la última marca; decide si la etiqueta ya maduró.",
    does: "Una alerta entra cuando esta fecha tiene al menos los días de maduración configurados en Operación.",
  },
  label_value_mapping: {
    hint: 'Traduce cada valor recibido a "fraud" o "no_fraud".',
    does: 'Ejemplo: {"Fraude":"fraud","No fraude":"no_fraud"}. No distingue mayúsculas. Las alertas con valores sin equivalencia quedan fuera.',
  },
} satisfies Record<string, SettingHelp>;

export type SettingHelpKey = keyof typeof SETTING_HELP;

export function SettingInfo({
  label,
  help,
  toggle = false,
  range,
  defaultValue,
}: {
  label: string;
  help: SettingHelp;
  toggle?: boolean;
  range?: string;
  defaultValue?: string;
}) {
  const rows = [
    ["Qué hace", help.does],
    [toggle ? "Encendido" : "Si lo subes", help.up],
    [toggle ? "Apagado" : "Si lo bajas", help.down],
    ["Costo y calidad", help.tradeoff],
    ["Por defecto", defaultValue],
    ["Rango válido", range],
    ["Punto de partida", help.recommended],
  ].filter((row): row is [string, string] => Boolean(row[1]));
  return (
    <CapabilityInfo label={label} title={label}>
      {help.warning && (
        <p className="mb-3 rounded-md border border-warning/40 bg-warning/5 p-2 text-[12px] text-text-primary">
          {help.warning}
        </p>
      )}
      <dl className="space-y-2 text-[12px] leading-relaxed">
        {rows.map(([term, detail]) => (
          <div key={term}>
            <dt className="font-medium text-text-primary">{term}</dt>
            <dd className="text-text-secondary">{detail}</dd>
          </div>
        ))}
      </dl>
    </CapabilityInfo>
  );
}
