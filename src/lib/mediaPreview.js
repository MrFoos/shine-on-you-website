// Lager et lite JPEG-forhåndsbilde i nettleseren, så /media ikke laster
// originalene (som kan være mange MB) bare for å vise rutenettet.
// Gir også bredde og høyde, som brukes til å sette liggende/stående.

const MAX_SIDE = 1200

function drawToJpeg(source, width, height) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve({ blob, width, height }) : reject(new Error('Kunne ikke lage forhåndsbilde'))),
      'image/jpeg',
      0.82
    )
  })
}

function imagePreview(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      drawToJpeg(img, img.naturalWidth, img.naturalHeight).then(resolve, reject).finally(() => URL.revokeObjectURL(url))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Nettleseren kunne ikke lese bildet'))
    }
    img.src = url
  })
}

function videoPreview(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    const done = (fn) => (arg) => {
      URL.revokeObjectURL(url)
      fn(arg)
    }
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.onloadedmetadata = () => {
      // Første bilde er ofte svart; ett sekund inn (eller midt i korte klipp) er tryggere.
      video.currentTime = Math.min(1, (video.duration || 0) / 2)
    }
    video.onseeked = () => {
      drawToJpeg(video, video.videoWidth, video.videoHeight).then(done(resolve), done(reject))
    }
    video.onerror = done(() => reject(new Error('Nettleseren kunne ikke lese videoen')))
    video.src = url
  })
}

/** @returns {Promise<{blob: Blob, width: number, height: number}>} */
export function makePreview(file) {
  return file.type.startsWith('video/') ? videoPreview(file) : imagePreview(file)
}
