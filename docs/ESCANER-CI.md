# Escáner de secretos en GitHub Actions

El flujo «Escáner de secretos» se ejecuta en cada push y pull request. Revisa los archivos versionados de la copia de trabajo y el árbol de cada commit nuevo. En un pull request recorre desde el SHA de la base hasta el SHA de la rama propuesta, excluyendo los commits alcanzables desde la base. En un push usa los SHA anterior y posterior. Si el push crea una rama, revisa los commits que no están en otras ramas remotas. Así detecta un secreto aunque otro commit lo haya borrado.

El CI no usa la lista de valores prohibidos (R8). El hook local la consulta cuando está configurada. Mantén sus valores fuera del repositorio público. El escáner tampoco inspecciona el contenido de submódulos ni el contenido de objetos Git LFS cuando el árbol contiene solo el puntero.

## Si falla el escaneo

Abre el registro del flujo en GitHub. Cada hallazgo muestra la ruta, la línea y la regla con el valor enmascarado. Revisa el archivo y el commit indicados en tu entorno local. Si el valor es real, revócalo o rótalo y coordina con el responsable del repositorio la retirada de los commits que lo contienen. Un commit posterior que borre el valor no limpia los anteriores. Si falla la comprobación de la huella, revisa el cambio del escáner antes de aprobarlo.

## Actualizar el escáner

Copia la versión revisada del escáner a `scripts/escanear-secretos.mjs` y ejecuta `sha256sum scripts/escanear-secretos.mjs`. Sustituye la huella en el paso «Verificar la huella del escáner» de `.github/workflows/escaner.yml`. Revisa juntos el cambio del script y la nueva huella en el pull request. Quien revise el PR también debe revisar los cambios al propio flujo y a las excepciones, porque GitHub puede ejecutar el flujo propuesto por el PR.

## Agregar una excepción

En `.escaner-permitidos`, agrega una línea con la regla y la huella SHA-256 de la coincidencia exacta en formato `R3 sha256:<huella> # Justificación`. Calcula la huella sobre el texto de la coincidencia en UTF-8, sin comillas ni salto de línea. Usa una excepción por ruta exacta solo si todo el archivo debe quedar fuera del escaneo y explica el motivo después de `#`. La excepción por ruta del escáner se apoya en la verificación previa de su huella. Ningún patrón de ruta puede excluir `index.html`.
