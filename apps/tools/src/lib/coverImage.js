// Pochette choisie sur l'appareil → petite image JPEG (max 200×280) gardée en base64 dans `cover_url`.
// Rejette si le fichier n'est pas une image lisible par le navigateur.
export const resizeImage = (file) => new Promise((resolve, reject) => {
  const img = new Image()
  const url = URL.createObjectURL(file)
  img.onload = () => {
    const ratio = Math.min(200 / img.width, 280 / img.height, 1)
    const canvas = document.createElement('canvas')
    canvas.width = img.width * ratio
    canvas.height = img.height * ratio
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    URL.revokeObjectURL(url)
    resolve(canvas.toDataURL('image/jpeg', 0.82))
  }
  img.onerror = () => {
    URL.revokeObjectURL(url)
    reject(new Error('Image illisible'))
  }
  img.src = url
})
