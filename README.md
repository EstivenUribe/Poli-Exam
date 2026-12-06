# Poli-Exam

Proyecto para mejorar la forma de presentar y controlar exámenes que podrían ser suplantados con IA.

Este repo tiene el frontend del **Examen Parcial — Pedagogía 1** (Politécnico Colombiano Jaime Isaza Cadavid). GitHub Pages lo publica en <https://estivenuribe.github.io/Poli-Exam/> y Google Sites lo muestra incrustado por URL, así que cada push a `main` aparece en el sitio en más o menos un minuto, sin volver a pegar código.

## Archivos

- `index.html`: todo el examen (HTML, CSS y JavaScript en un solo archivo). Se comunica con el backend de Apps Script mediante `WEBHOOK_URL`, la URL `/exec`.

El backend (`Code.gs`) está en un repo privado aparte y se despliega por su cuenta.

## Reglas, porque el repo es público

- Aquí no van el código docente, los PINs, las cédulas ni código del backend. El código docente solo lo conoce el servidor: lo que se escribe en el campo de cédula se envía a `check_access` y es el servidor quien decide si es el docente. Por eso el código docente debe tener al menos una letra.
- `WEBHOOK_URL` no es secreta: cualquier estudiante la ve en su navegador.
- `SALT_RESPALDO` tampoco puede ser secreta, porque el navegador la necesita para firmar los códigos de respaldo sin conexión. Un código de respaldo prueba que salió de esta página, no que sea honesto: regístralo solo cuando hubo una falla real de conexión.

## Probar un cambio

Abre la URL de GitHub Pages después del push. El indicador «Servidor en línea» confirma que la página llega a Apps Script.
