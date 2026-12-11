# O8B Content Studio

El cliente graba; O8B planea, escribe, edita, organiza y mide. Un solo motor sirve a creadores externos, a proyectos internos (un proyecto musical, la cuenta personal del director) y a negocios administrados que contraten contenido.

## 1. Flujo

```
Expediente → Investigación → Estrategia → Ideas → Guiones → Grabación (cliente)
→ Edición → Aprobación (cliente) → Calendario → Publicación → Analítica ─┐
        ▲                                                               │
        └──────────────── aprendizajes para la siguiente ronda ─────────┘
```

Cada pieza (`content_items`) avanza por estas etapas: `idea`, `guion`, `por_grabar`, `material_recibido`, `en_edicion`, `por_aprobar`, `aprobada`, `programada`, `publicada`, `medida`, `descartada`.

## 2. Orden de construcción

| Fase | Módulos | Resultado |
| --- | --- | --- |
| 1 (ahora) | Expedientes (núcleo), Identidad de marca, Portafolios | Se puede dar de alta un creador, capturar su marca y generar su portafolio en PDF. |
| 2 | Guiones, Calendario, Aprobaciones | Se planea y aprueba contenido mensual. |
| 3 | Edición asistida, Biblioteca | Subtítulos y cortes con herramientas locales. |
| 4 | Analítica, Campañas, Publicación asistida | Métricas por pieza y reportes mensuales. |

## 3. Expediente universal de creadores (onboarding)

Se captura una vez y lo usan todos los módulos. Cada dato lleva su **fuente** (`cliente`, `captura de pantalla`, `API`, `O8B`) y su **fecha**; las métricas sin fuente no se usan en portafolios.

Marcas: **B** = necesario para el portafolio Basic; **P** = Plus; **★** = Pro o gestión mensual; sin marca = opcional.

### Identidad
- Nombre profesional **B** · Nombre artístico **B** · Biografía breve **B** · Ciudad y país **B** · Idiomas · Personalidad (3 adjetivos) · Historia como creador · Cómo quiere presentarse ante las marcas **B**

### Identidad visual
- Colores preferidos **B** · Tipografías · Estética (referencias) **B** · Fotografías (3 a 5) **B** · Logotipo · Estilos que no quiere **B**

### Especialización
- Nichos de contenido **B** · Temas principales y secundarios · Productos o servicios que promociona · Público objetivo **P** · Restricciones (temas o marcas que no acepta) **B**

### Redes y estadísticas
- Plataformas, usuarios y enlaces **B** · Seguidores **B** · Reproducciones, alcance e interacciones **P** · Crecimiento y retención **P** · Datos demográficos de la audiencia **P** · Contenido con mejor rendimiento **B** · Historial de métricas ★

Las estadísticas se toman de las capturas del panel de la app (Instagram «Estadísticas», TikTok «Analíticas») con fecha visible, o por API si el creador autoriza. **Nunca se estiman ni se redondean hacia arriba.**

### Colaboraciones
- Marcas anteriores **B** · Productos promocionados · Tipo (pagada o por intercambio) **P** · Enlaces a las publicaciones **B** · Resultados verificables **P** · Testimonios autorizados **P**

Una colaboración se muestra en el portafolio solo si el creador confirma que puede mencionarla.

### Producción
- Equipo disponible · Horas por semana para grabar ★ · Formatos que domina · Recursos (locaciones, iluminación) · Biblioteca de material ★

### Objetivos
- Crecimiento esperado ★ · Posicionamiento · Marcas deseadas **P** · Frecuencia de publicación ★ · Expectativas comerciales · Metas a 3 y 12 meses ★

### Contacto y autorizaciones (`approvals`)
- Correo profesional **B** · Contacto comercial **B** · Autorización para usar sus imágenes **B** · Información que se puede publicar en el portafolio **B** · Permiso para gestionar cuentas ★ · Autorización de tarifas públicas (Plus)

Formato de entrega al cliente: un formulario sencillo (HTML local o un documento compartido) y una lista de capturas que debe enviar. La respuesta se captura en el expediente; los archivos van a `Datos O8B/archivos/<expediente>/`.

## 4. Portafolios: especificación de los tres niveles

**Regla:** los tres niveles usan la misma calidad de diseño. Cambia el alcance, no la estética. El Basic debe verse mejor de lo que el cliente haría solo con una plantilla gratuita.

### Cómo se produce (costo de herramientas $0)

1. Plantilla HTML propia de O8B con variables de identidad visual (colores, tipografía, foto principal).
2. Los datos salen del expediente; los campos vacíos **no se muestran** (no se rellenan con texto inventado).
3. El PDF se genera con Microsoft Edge sin ventana a partir del HTML, a tamaño fijo.
4. Una revisión automática bloquea la entrega si falta autorización de imágenes o si una métrica no tiene fuente y fecha.

### Contenido por nivel

| Sección | Basic | Plus | Pro |
| --- | :-: | :-: | :-: |
| Diseño personalizado con identidad visual | ✓ | ✓ | ✓ |
| Portada con foto, nombre y frase de presentación | ✓ | ✓ | ✓ |
| Biografía | ✓ | ✓ | ✓ |
| Estadísticas principales (seguidores, mejor contenido) con fecha | ✓ | ✓ | ✓ |
| Nichos de contenido | ✓ | ✓ | ✓ |
| Marcas con las que ha colaborado | ✓ | ✓ | ✓ |
| Contenido destacado (enlaces o códigos QR) | ✓ | ✓ | ✓ |
| Enlaces y contacto comercial | ✓ | ✓ | ✓ |
| Perfil de audiencia (edad, género, ciudades) |  | ✓ | ✓ |
| Catálogo de servicios para marcas |  | ✓ | ✓ |
| Colaboraciones detalladas y casos verificables |  | ✓ | ✓ |
| Tarifario (solo con autorización) |  | ✓ | ✓ |
| Galería de contenido |  | ✓ | ✓ |
| Presentación comercial ampliada |  | ✓ | ✓ |
| Sitio web responsivo con navegación |  |  | ✓ |
| Galería multimedia y videos integrados |  |  | ✓ |
| Botones de contacto (correo, WhatsApp, redes) |  |  | ✓ |
| PDF complementario | PDF | PDF | ✓ |

| Medida | Basic | Plus | Pro |
| --- | --- | --- | --- |
| Páginas del PDF | 2 a 3 | 5 a 8 | PDF de 2 a 3 + sitio |
| Rondas de cambios | 1 | 1 | 2 |
| Entrega | PDF | PDF | PDF + enlace web |
| Actualización | Cifras, marcas y contenido destacado con la misma plantilla. | Igual | Igual, más el sitio |

**Pro:** el sitio es estático (HTML, CSS, sin servidor). Alojamiento, dominio y mantenimiento se cotizan aparte; hay opciones gratuitas de alojamiento estático que deben revisarse en sus condiciones vigentes antes de ofrecerse.

**Muestra comercial:** el primer portafolio de cada nivel se hace con un proyecto interno (datos reales y propios) para enseñarlo a prospectos sin usar datos de ningún cliente.

## 5. Reutilización del motor

| Tipo de expediente | Qué usa | Particularidad |
| --- | --- | --- |
| Creador externo | Todo | Facturable. |
| Proyecto musical interno | Marca, guiones, calendario, analítica | El portafolio se vuelve un **Electronic Press Kit** (misma plantilla, secciones: música, lanzamientos, prensa, contacto de booking). Sin ingresos. |
| Cuenta personal del director | Marca, estrategia, guiones, calendario, analítica | Sin ingresos. Sirve de caso de prueba del motor. |
| Negocio administrado (NC, LAFRA…) | Lo que contrate | Se agrega un servicio a su expediente existente; su marca ya existe en la oficina. |

## 6. Herramientas de producción a evaluar (sin costo)

| Necesidad | Opción local o gratuita | Por revisar |
| --- | --- | --- |
| Cortes, formato vertical, música | FFmpeg | Licencia de la música: solo bibliotecas libres o la música propia del cliente. |
| Subtítulos | Reconocimiento de voz local de código abierto | Velocidad en la PC sin tarjeta gráfica. |
| Guiones, ideas, descripciones, hashtags | Claude y ChatGPT (suscripciones actuales) | Que el uso mensual alcance. |
| Publicación | Manual al inicio, con recordatorio desde el calendario | Las API de Instagram y TikTok piden cuenta profesional, app registrada y revisión; TikTok limita las publicaciones de apps sin auditar. Evaluar después. |
| Métricas | Capturas con fecha al inicio; luego API de Meta con permiso del creador | Permisos y revisión de la app de Meta. |

## 7. Condiciones de servicio (plantilla)

- Videos de hasta 60 segundos; ediciones complejas se cotizan aparte.
- Una ronda de cambios por pieza.
- El cliente entrega el material grabado en la fecha del calendario; si no llega, la pieza se recorre y no se acumula.
- Publicidad pagada no incluida.
- Nada se publica sin aprobación registrada de la pieza.
