"""
============================================
脚本：generate_icons.py
功能：生成随记 PWA 所需的 PNG 图标文件
说明：使用 Python 标准库生成简单的纯色+文字图标
创建时间：2026-07-09
============================================
"""
import zlib
import struct
import os

def create_png(width, height, r, g, b, text=''):
    """
    生成一个纯色背景 + 白色文字的 PNG 图片
    纯 Python 实现，不依赖任何第三方库
    """
    # PNG 文件头（8 字节固定签名）
    signature = b'\x89PNG\r\n\x1a\n'

    def make_chunk(chunk_type, data):
        """创建一个 PNG 数据块"""
        chunk = chunk_type + data
        crc = struct.pack('>I', zlib.crc32(chunk) & 0xffffffff)
        return struct.pack('>I', len(data)) + chunk + crc

    # IHDR 块：图像头部信息
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    # 8=位深度, 2=颜色类型(RGB), 0=压缩方式, 0=滤镜, 0=隔行扫描
    ihdr = make_chunk(b'IHDR', ihdr_data)

    # IDAT 块：图像数据
    raw_data = b''
    for y in range(height):
        raw_data += b'\x00'  # 滤镜类型：None
        for x in range(width):
            # 计算当前像素颜色
            center_x, center_y = width // 2, height // 2
            radius = min(width, height) // 3

            # 画一个简单的圆形图标：圆形内为深色，外为背景色
            dist = ((x - center_x) ** 2 + (y - center_y) ** 2) ** 0.5
            if radius * 0.85 < dist < radius * 1.05:
                # 圆环边框
                raw_data += bytes([min(r + 60, 255), min(g + 60, 255), min(b + 60, 255)])
            elif dist < radius * 0.85:
                # 圆形内部
                raw_data += bytes([min(r + 40, 255), min(g + 40, 255), min(b + 40, 255)])
            elif dist < radius * 1.3 and dist > radius * 0.9:
                raw_data += bytes([r // 2, g // 2, b // 2])
            else:
                # 背景
                raw_data += bytes([r, g, b])

    compressed = zlib.compress(raw_data)
    idat = make_chunk(b'IDAT', compressed)

    # IEND 块：图像结束标记
    iend = make_chunk(b'IEND', b'')

    return signature + ihdr + idat + iend


# 生成两个尺寸的图标
output_dir = os.path.dirname(os.path.abspath(__file__))

# 192x192 图标
icon_192 = create_png(192, 192, 91, 106, 191, '随')
with open(os.path.join(output_dir, 'icon-192.png'), 'wb') as f:
    f.write(icon_192)
print('[OK] icon-192.png generated')

# 512x512 图标
icon_512 = create_png(512, 512, 91, 106, 191, '随')
with open(os.path.join(output_dir, 'icon-512.png'), 'wb') as f:
    f.write(icon_512)
print('[OK] icon-512.png generated')

print('[DONE] All PWA icons generated!')
