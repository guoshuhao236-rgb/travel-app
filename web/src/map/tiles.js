import L from 'leaflet'
// 腾讯瓦片为 TMS 坐标（y 从下往上），Leaflet 默认从上往下，需翻转 y
const TencentLayer = L.TileLayer.extend({
  getTileUrl(coords) {
    const data = { ...coords, s: this._getSubdomain(coords), y: Math.pow(2, coords.z) - 1 - coords.y }
    return L.Util.template(this._url, data)
  },
})

export function tencentTileLayer() {
  return new TencentLayer('https://rt{s}.map.gtimg.com/tile?z={z}&x={x}&y={y}&styleid=1&version=119', {
    subdomains: ['0', '1', '2', '3'],
    maxZoom: 18,
    tileSize: 256,
    attribution: '© 腾讯地图',
  })
}

// 项目内坐标统一存 [lng, lat]，Leaflet 需要 [lat, lng]
export function toLatLng(center) {
  return [center[1], center[0]]
}
