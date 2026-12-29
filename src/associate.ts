import { link } from './connect'
self.onmessage = ({ data }) => self.postMessage({ serial: data.serial, cards: link(data.items) })
