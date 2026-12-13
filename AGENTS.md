# Instrucciones para agentes

- Este repo es **público** y GitHub Pages lo publica desde `main`. Un push a `main` llega a los estudiantes en más o menos un minuto. Trabaja en una rama y abre un pull request; no hagas push directo a `main` mientras haya un examen en curso.
- Todo el examen vive en `index.html`. Google Sites incrusta la URL de GitHub Pages, así que no lo partas en archivos que dependan de rutas fuera de este repo.
- Nunca agregues secretos: ni código docente, ni PINs (tampoco como valor por defecto), ni cédulas o nombres de estudiantes, ni código del backend. El backend está en el repo privado `EstivenUribe/Poli-Exam-API`.
- El acceso docente se valida solo en el servidor: el texto del campo de cédula se envía tal cual a `check_access` cuando trae letras. No vuelvas a poner `TEACHER_CODE` en el cliente.
- Las llamadas al backend usan `apiPost(action, payload)`: `POST` a `WEBHOOK_URL` con `Content-Type: text/plain;charset=utf-8` y cuerpo JSON. No lo cambies a `application/json`: eso dispara un preflight CORS que Apps Script no responde.
- `SALT_RESPALDO` debe coincidir con la de `Code.gs` en el repo privado.
- Antes de hacer commit, revisa la sintaxis del script embebido; por ejemplo, extrae el bloque `<script>` a un `.js` y corre `node --check`.
- El plan de trabajo vigente está en el repo privado, `../Poli-Exam-API/docs/ORQUESTACION.md`. Léelo antes de empezar cualquier tarea.
- El cliente elige el servidor en `elegirServidor()`. Usa producción siempre, salvo en HTTP en `localhost` o `127.0.0.1` con una URL válida de staging inyectada por `scripts/servir-staging.mjs`. Nunca se acepta una URL de servidor desde la dirección de la página.
