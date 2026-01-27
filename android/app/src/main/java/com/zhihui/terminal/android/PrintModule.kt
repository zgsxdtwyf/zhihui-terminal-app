package com.zhihui.terminal.android

import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.util.Log
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.print.printlib.export.PrintApis
import com.print.printlib.export.preDefiniation
import org.json.JSONArray
import org.json.JSONObject

import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import android.os.Handler
import android.os.Looper
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.Color

class PrintModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
    private val TAG = "PrintModule"
    private val ENCODE = "gb2312"
    private var printApis: PrintApis? = null
    private var objId: Int = 0
    private var printName: String = ""
    private var printPort: Any? = null
    // 保存原始连接信息，用于重新连接
    private var originalPrintName: String = ""
    private var originalPrintPort: String = ""
    
    // Create Main Thread Handler
    private val handler = Handler(Looper.getMainLooper())
    
    // 获取BluetoothAdapter（兼容新旧API）
    private val bluetoothAdapter: BluetoothAdapter? = run {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // API 31+ 使用 BluetoothManager
            val bluetoothManager = reactContext.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
            bluetoothManager?.adapter
        } else {
            // API < 31 使用旧方法
            @Suppress("DEPRECATION")
            BluetoothAdapter.getDefaultAdapter()
        }
    }
    private var foundDevices = ArrayList<BluetoothDevice>()
    
    // 连接状态管理
    @Volatile private var isPrinting = false // 标记是否正在打印
    @Volatile private var isDisconnected = false // 标记是否已断开连接
    private var disconnectionReceiver: BroadcastReceiver? = null // 断开连接监听器

    init {
        initializePrintApis()
    }

    private fun initializePrintApis(force: Boolean = false) {
        if (printApis != null && !force) return

        val context = currentActivity ?: reactContext.applicationContext
        
        val latch = CountDownLatch(1)
        
        val initRunnable = Runnable {
            try {
                Log.d(TAG, "Initializing PrintApis on Main Thread with context: $context")
                printApis = PrintApis(context, handler)
                printApis?.CON_SetLogLevel(3)
                Log.d(TAG, "PrintApis initialized success")
            } catch (e: Exception) {
                Log.e(TAG, "Failed to initialize PrintApis", e)
            } finally {
                latch.countDown()
            }
        }

        if (Looper.myLooper() == Looper.getMainLooper()) {
            initRunnable.run()
        } else {
            Log.d(TAG, "Posting init to Main Thread")
            handler.post(initRunnable)
            try {
                val success = latch.await(3, TimeUnit.SECONDS)
                if (!success) Log.e(TAG, "Timed out waiting for PrintApis init")
            } catch (e: InterruptedException) {
                Log.e(TAG, "Interrupted waiting for PrintApis init", e)
            }
        }
    }

    override fun getName(): String {
        return "PrintModule"
    }

    @ReactMethod
    fun getPairedDevices(promise: Promise) {
        try {
            if (bluetoothAdapter == null) {
                promise.reject("NO_BLUETOOTH", "Bluetooth not supported")
                return
            }
            
            val pairedDevices = bluetoothAdapter.bondedDevices
            val devices = Arguments.createArray()
            
            pairedDevices?.forEach { device ->
                val map = Arguments.createMap()
                map.putString("name", device.name ?: "Unknown Device")
                map.putString("address", device.address)
                devices.pushMap(map)
            }
            promise.resolve(devices)
        } catch (e: Exception) {
            promise.reject("PAIRED_DEVICES_ERROR", e.message)
        }
    }

    @ReactMethod
    fun scanBluetooth(promise: Promise) {
        Log.d(TAG, "scanBluetooth called")
        foundDevices.clear()
        
        if (bluetoothAdapter == null) {
            promise.reject("NO_BLUETOOTH", "Bluetooth not supported")
            return
        }

        if (!bluetoothAdapter.isEnabled) {
            promise.reject("BLUETOOTH_DISABLED", "Bluetooth is disabled")
            return
        }

        val filter = IntentFilter(BluetoothDevice.ACTION_FOUND)
        reactContext.registerReceiver(receiver, filter)

        if (bluetoothAdapter.isDiscovering) {
            bluetoothAdapter.cancelDiscovery()
        }
        
        bluetoothAdapter.startDiscovery()
        Log.d(TAG, "Bluetooth discovery started")
        promise.resolve(true)
    }

    @ReactMethod
    fun stopScan() {
        Log.d(TAG, "stopScan called")
        try {
            reactContext.unregisterReceiver(receiver)
        } catch (e: IllegalArgumentException) {
            // Receiver not registered
        }
        try {
            if (bluetoothAdapter?.isDiscovering == true) {
                bluetoothAdapter.cancelDiscovery()
            }
        } catch (e: Exception) {
             Log.e(TAG, "Error stopping scan", e)
        }
    }

    @ReactMethod
    fun getSupportPrinters(promise: Promise) {
         try {
             val printers = printApis?.CON_GetSupportPrinters()
             val array = Arguments.createArray()
             printers?.forEach {
                 array.pushString(it)
             }
             Log.d(TAG, "Supported printers: $printers")
             promise.resolve(array)
         } catch (e: Exception) {
             promise.reject("GET_PRINTERS_ERROR", e.message)
         }
    }

    @ReactMethod
    fun connect(printName: String, printPort: String, promise: Promise) {
        Log.d(TAG, "Attempting to connect to: $printName ($printPort)")
        
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Log.d(TAG, "Has MANAGE_EXTERNAL_STORAGE: ${Environment.isExternalStorageManager()}")
        }
        
        ensureLogDir()

        try {
            // Check if we are already connected to this device
            if (objId > 0 && this.printName == printName && this.printPort == printPort) {
                 Log.d(TAG, "Already connected to $printName")
                 promise.resolve(true)
                 return
            }

            if (objId > 0) {
                Log.d(TAG, "Closing previous connection (objId=$objId)")
                printApis?.CON_CloseDevices(objId)
                objId = 0
            }

            initializePrintApis(true)

            // Auto-detect correct printer model name if the passed one (likely Bluetooth name) is not supported
            val supported = printApis?.CON_GetSupportPrinters()
            Log.d(TAG, "Supported printers from SDK: $supported")
            
            var effectivePrintName = printName
            if (supported != null && !supported.contains(printName)) {
                Log.w(TAG, "Provided name '$printName' is not a known Printer Model. Searching for default...")
                // Try RD-V3 first (common model), then fallback to first available
                if (supported.contains("RD-V3")) {
                    effectivePrintName = "RD-V3"
                    Log.i(TAG, "Overriding '$printName' with RD-V3 (common model)")
                } else if (supported.isNotEmpty()) {
                    effectivePrintName = supported[0]
                    Log.i(TAG, "Overriding '$printName' with default printer model: '$effectivePrintName'")
                }
            }

            this.printName = effectivePrintName // Update state with effective name

            Log.d(TAG, "Calling CON_ConnectDevices (Classic) with model: $effectivePrintName, port: $printPort")
            printApis?.setPacketSize(256)
            var id = printApis?.CON_ConnectDevices(effectivePrintName, printPort) ?: 0
            
            Log.d(TAG, "CON_ConnectDevices returned: $id")

            if (id <= 0) {
                Log.d(TAG, "Classic connection failed (id=$id). Attempting CON_ConnectDevices_ble...")
                val activity = currentActivity
                if (activity != null) {
                    try {
                        id = printApis?.CON_ConnectDevices_ble(activity, effectivePrintName, printPort) ?: 0
                        Log.d(TAG, "CON_ConnectDevices_ble returned: $id")
                        
                        if (id <= 0) {
                             Log.e(TAG, "BLE Connection failed with code: $id. Model: $effectivePrintName, Address: $printPort")
                        }

                    } catch (e: Exception) {
                        Log.e(TAG, "CON_ConnectDevices_ble failed with exception", e)
                    }
                } else {
                    Log.w(TAG, "Current Activity is null, cannot attempt BLE connection")
                }
            }

            if (id > 0) {
                objId = id
                this.printPort = printPort
                // 保存原始连接信息用于重新连接
                this.originalPrintName = effectivePrintName
                this.originalPrintPort = printPort.toString()
                // 重置断开标志
                isDisconnected = false
                // 注册断开连接监听器
                registerDisconnectionReceiver(printPort)
                Log.i(TAG, "Connected successfully! objId=$objId")
                promise.resolve(true)
            } else {
                Log.e(TAG, "Connection failed. Return code: $id")
                promise.reject("CONNECT_ERROR", "连接打印机失败 (code: $id)")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Exception during connection", e)
            promise.reject("CONNECT_ERROR", e.message ?: "连接打印机失败")
        }
    }

    @ReactMethod
    fun disconnect(promise: Promise) {
        try {
            // 取消注册断开连接监听器
            unregisterDisconnectionReceiver()
            
            if (objId > 0) {
                printApis?.CON_CloseDevices(objId)
                objId = 0
            }
            // 清除连接信息
            printName = ""
            printPort = null
            originalPrintName = ""
            originalPrintPort = ""
            isDisconnected = false
            isPrinting = false
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("DISCONNECT_ERROR", e.message)
        }
    }

    @ReactMethod
    fun isConnected(promise: Promise) {
        val connected = objId > 0
        Log.d(TAG, "isConnected check: $connected")
        promise.resolve(connected)
    }
    
    /**
     * 检查打印机是否真的可用（通过查询状态）
     * 返回 true 表示连接正常，false 表示连接异常
     */
    private fun checkPrinterAvailable(): Boolean {
        if (objId <= 0) {
            Log.w(TAG, "checkPrinterAvailable: objId=$objId, not connected")
            return false
        }
        
        try {
            // 尝试查询打印机状态，超时时间设为1秒（快速检测）
            val status = printApis?.CON_QueryJobStatus(objId, 1000) ?: 0
            // 状态码：0=未连接, 1=超时, 2=打印完成, 3=缺纸, 4=异常
            // 如果返回0，说明打印机未连接或已断开
            if (status == 0) {
                Log.w(TAG, "checkPrinterAvailable: Printer status check returned 0 (not connected)")
                return false
            }
            // 其他状态（1=超时但可能还在处理, 2=正常, 3=缺纸但连接正常, 4=异常但连接存在）
            // 都认为连接存在，只是可能有其他问题
            Log.d(TAG, "checkPrinterAvailable: Printer status=$status, connection seems OK")
            return true
        } catch (e: Exception) {
            Log.e(TAG, "checkPrinterAvailable: Exception checking printer status", e)
            // 如果查询状态时抛出异常，可能是连接已断开
            return false
        }
    }
    
    /**
     * 尝试重新连接打印机
     * 使用保存的原始连接信息
     */
    private fun reconnectPrinter(): Boolean {
        if (originalPrintName.isEmpty() || originalPrintPort.isEmpty()) {
            Log.e(TAG, "reconnectPrinter: No saved connection info available")
            return false
        }
        
        Log.i(TAG, "Attempting to reconnect printer: $originalPrintName ($originalPrintPort)")
        
        try {
            // 先关闭旧连接
            if (objId > 0) {
                try {
                    printApis?.CON_CloseDevices(objId)
                } catch (e: Exception) {
                    Log.w(TAG, "Error closing old connection during reconnect", e)
                }
                objId = 0
            }
            
            // 重新初始化
            initializePrintApis(true)
            
            // 获取支持的打印机列表
            val supported = printApis?.CON_GetSupportPrinters()
            var effectivePrintName = originalPrintName
            if (supported != null && !supported.contains(originalPrintName)) {
                if (supported.contains("RD-V3")) {
                    effectivePrintName = "RD-V3"
                } else if (supported.isNotEmpty()) {
                    effectivePrintName = supported[0]
                }
            }
            
            this.printName = effectivePrintName
            
            // 尝试经典蓝牙连接
            printApis?.setPacketSize(256)
            var id = printApis?.CON_ConnectDevices(effectivePrintName, originalPrintPort.toString()) ?: 0
            
            // 如果经典连接失败，尝试BLE连接
            if (id <= 0) {
                val activity = currentActivity
                if (activity != null) {
                    try {
                        id = printApis?.CON_ConnectDevices_ble(activity, effectivePrintName, originalPrintPort.toString()) ?: 0
                    } catch (e: Exception) {
                        Log.e(TAG, "BLE reconnection failed", e)
                    }
                }
            }
            
            if (id > 0) {
                objId = id
                this.printPort = originalPrintPort
                // 重置断开标志
                isDisconnected = false
                // 重新注册断开连接监听器
                registerDisconnectionReceiver(originalPrintPort.toString())
                Log.i(TAG, "Reconnected successfully! objId=$objId")
                return true
            } else {
                Log.e(TAG, "Reconnection failed. Return code: $id")
                isDisconnected = true
                return false
            }
        } catch (e: Exception) {
            Log.e(TAG, "Exception during reconnection", e)
            return false
        }
    }

    @ReactMethod
    fun printData(data: ReadableMap, promise: Promise) {
        // 首先检查是否已标记为断开
        if (isDisconnected) {
            Log.w(TAG, "⚠️ Printer is marked as disconnected, cannot print")
            promise.reject("NOT_CONNECTED", "打印机连接已断开，请重新连接")
            return
        }
        
        // 检查连接状态
        if (objId <= 0) {
            Log.e(TAG, "Print failed: objId=$objId (not connected)")
            isDisconnected = true
            promise.reject("NOT_CONNECTED", "Printer is not connected")
            return
        }
        
        // 快速检查连接状态（使用更短的超时时间）
        if (objId > 0) {
            try {
                val status = printApis?.CON_QueryJobStatus(objId, 300) ?: 0 // 300ms快速检查
                if (status == 0) {
                    // 连接已断开，尝试重连
                    val reconnected = reconnectPrinter()
                    if (!reconnected) {
                        isDisconnected = true
                        promise.reject("NOT_CONNECTED", "打印机连接异常，请检查打印机是否已开机并重新连接")
                        return
                    }
                    isDisconnected = false
                }
            } catch (e: Exception) {
                // 查询失败，假设连接正常，继续打印
            }
        }

        try {
            Log.d(TAG, "Starting print job with objId=$objId")
            
            // Check print type preference (label or standard)
            // If printType is specified in data, use it; otherwise auto-detect
            val printType = data.getString("printType") ?: "auto"
            // Only RD-TB3 fully supports TSPL label printing
            val isLabelPrinter = printName.equals("RD-TB3", ignoreCase = true)
            
            val useLabelFormat = when (printType.lowercase()) {
                "label" -> isLabelPrinter // Only use TSPL if printer supports it
                "standard" -> false
                else -> false // Default to standard format for compatibility
            }
            
            Log.d(TAG, "Printer model: $printName, printType: $printType, useLabelFormat: $useLabelFormat")
            
            if (useLabelFormat) {
                // Use TSPL label printing format (only for RD-TB3)
                printLabelFormat(data, promise)
            } else {
                // Use standard ASCII printing format with optimized layout
                printStandardFormat(data, promise)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Print error", e)
            promise.reject("PRINT_ERROR", e.message ?: "打印失败")
        }
    }
    
    private fun printLabelFormat(data: ReadableMap, promise: Promise) {
        // For now, fallback to standard format since TSPL API signatures need verification
        // This will be implemented when we have access to RD-TB3 printer for testing
        Log.w(TAG, "TSPL label format requested but falling back to standard format for compatibility")
        printStandardFormat(data, promise)
    }
    
    /**
     * Convert text to bitmap and print as image
     * This is needed because some printers don't support text printing mode
     */
    private fun printAsBitmap(text: String, promise: Promise) {
        try {
            Log.d(TAG, "=== Starting bitmap printing ===")
            Log.d(TAG, "Input text length: ${text.length}")
            Log.d(TAG, "Input text preview (first 200 chars): ${text.take(200)}")
            Log.d(TAG, "Input text lines: ${text.split("\r\n", "\n").size}")
            Log.d(TAG, "Converting text to bitmap for printing...")
            
            // Calculate bitmap dimensions
            // Standard thermal printer width: 384 dots (48mm at 203 DPI)
            val printerWidth = 384
            val fontSize = 18f
            val lineSpacing = 22f
            val padding = 0 // Start from left edge for better compatibility
            val lines = text.split("\r\n", "\n").filter { it.isNotEmpty() }
            
            // Setup paint to measure text
            val paint = Paint().apply {
                color = Color.BLACK
                textSize = fontSize
                typeface = Typeface.MONOSPACE
                isAntiAlias = false // Better for thermal printing
            }
            
            // Calculate bitmap height based on actual text
            val textMetrics = paint.fontMetrics
            val actualLineHeight = (textMetrics.descent - textMetrics.ascent + lineSpacing).toInt()
            val bitmapHeight = (lines.size * actualLineHeight) + (padding * 2)
            
            Log.d(TAG, "Creating bitmap: ${printerWidth}x${bitmapHeight}, ${lines.size} lines")
            
            // Create bitmap with ARGB_8888 for better quality
            val bitmap = Bitmap.createBitmap(printerWidth, bitmapHeight, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            canvas.drawColor(Color.WHITE)
            
            // Draw text line by line
            var y = padding.toFloat() - textMetrics.ascent
            for (line in lines) {
                // Remove leading/trailing whitespace and measure
                val trimmedLine = line.trim()
                val textWidth = paint.measureText(trimmedLine)
                
                // Calculate X position to center or left-align
                // For thermal printers, usually left-align is better
                val x = padding.toFloat()
                
                if (textWidth > printerWidth - (padding * 2)) {
                    // Text too long, try to wrap or truncate
                    Log.w(TAG, "Line too long: '$trimmedLine' (${textWidth}px > ${printerWidth - padding * 2}px)")
                }
                
                // Draw text from left edge (with padding)
                canvas.drawText(trimmedLine, x, y, paint)
                y += actualLineHeight
                Log.d(TAG, "Drew line: '$trimmedLine' at x=$x, y=$y (width=${textWidth}px)")
            }
            
            // Verify bitmap: check if there are black pixels in the first few columns
            var leftSideBlackPixels = 0
            var leftSideBlackPixelDetails = mutableListOf<String>()
            for (x in 0 until minOf(50, printerWidth)) {
                for (y in 0 until minOf(50, bitmapHeight)) {
                    val pixel = bitmap.getPixel(x, y)
                    val red = Color.red(pixel)
                    val green = Color.green(pixel)
                    val blue = Color.blue(pixel)
                    val gray = (red + green + blue) / 3
                    if (gray < 128) {
                        leftSideBlackPixels++
                        if (leftSideBlackPixelDetails.size < 10) {
                            leftSideBlackPixelDetails.add("x=$x, y=$y, RGB=($red,$green,$blue), gray=$gray")
                        }
                    }
                }
            }
            Log.d(TAG, "Left side (first 50x50 pixels) black pixels: $leftSideBlackPixels")
            if (leftSideBlackPixelDetails.isNotEmpty()) {
                Log.d(TAG, "Left side black pixel details (first 10):")
                leftSideBlackPixelDetails.forEach { Log.d(TAG, "  $it") }
            }
            
            // Verify bitmap has content by checking a few pixels
            var blackPixelCount = 0
            var blackPixelDetails = mutableListOf<String>()
            for (x in 0 until minOf(100, printerWidth)) {
                for (y in 0 until minOf(100, bitmapHeight)) {
                    val pixel = bitmap.getPixel(x, y)
                    val red = Color.red(pixel)
                    val green = Color.green(pixel)
                    val blue = Color.blue(pixel)
                    val gray = (red + green + blue) / 3
                    if (gray < 128) {
                        blackPixelCount++
                        if (blackPixelDetails.size < 20) {
                            blackPixelDetails.add("x=$x, y=$y, RGB=($red,$green,$blue), gray=$gray")
                        }
                    }
                }
            }
            Log.d(TAG, "Bitmap created: ${bitmap.width}x${bitmap.height}, black pixels in sample: $blackPixelCount")
            if (blackPixelDetails.isNotEmpty()) {
                Log.d(TAG, "Black pixel details (first 20):")
                blackPixelDetails.forEach { Log.d(TAG, "  $it") }
            }
            
            // Check specific text positions - verify text was drawn
            // Calculate actual Y positions based on how text was drawn
            Log.d(TAG, "Checking text drawing positions:")
            var checkY = padding.toFloat() - textMetrics.ascent
            for (i in 0 until minOf(lines.size, 5)) {
                val line = lines[i].trim()
                if (line.isNotEmpty()) {
                    val actualY = checkY.toInt()
                    var lineBlackPixels = 0
                    // Check a range around the text baseline (text may span multiple pixels vertically)
                    for (yOffset in -5..5) {
                        val checkYPos = actualY + yOffset
                        if (checkYPos >= 0 && checkYPos < bitmapHeight) {
                            for (x in padding until minOf(padding + printerWidth / 2, printerWidth)) {
                                val pixel = bitmap.getPixel(x, checkYPos)
                                val gray = (Color.red(pixel) + Color.green(pixel) + Color.blue(pixel)) / 3
                                if (gray < 128) {
                                    lineBlackPixels++
                                }
                            }
                        }
                    }
                    Log.d(TAG, "  Line $i ('$line'): actualY=${actualY.toInt()}, black pixels in range: $lineBlackPixels")
                    checkY += actualLineHeight
                }
            }
            
            // Initialize printer
            Log.d(TAG, "Initializing printer for bitmap printing...")
            printApis?.CON_PageStart(objId)
            Log.d(TAG, "CON_PageStart sent")
            printApis?.ASCII_CtrlReset(objId)
            Log.d(TAG, "ASCII_CtrlReset sent")
            printApis?.ASCII_SetDensity(objId, 1, 6)
            Log.d(TAG, "ASCII_SetDensity(1, 6) sent")
            Thread.sleep(100)
            Log.d(TAG, "Printer initialization complete, starting bitmap transmission...")
            
            // Print bitmap using DRAW_PrintBitmap or similar method
            // Note: We need to check the actual API method name
            // For now, try to use ASCII_PrintString with bitmap data
            // Or use a bitmap printing method if available
            
            // Convert bitmap to bytes (monochrome format for thermal printer)
            val bitmapBytes = bitmapToMonochromeBytes(bitmap)
            Log.d(TAG, "Bitmap converted to monochrome bytes: ${bitmapBytes.size} bytes")
            
            // Send bitmap using ESC/POS command format
            // ESC * m nL nH d1...dk - Print raster bitmap (one row at a time)
            // m = 0 (8-dot single density), 1 (8-dot double density), 32 (24-dot single density), 33 (24-dot double density)
            val width = bitmap.width
            val height = bitmap.height
            val bytesPerRow = (width + 7) / 8
            
            // Use mode 0 (8-dot single density) for better compatibility and faster processing
            // Mode 0 = 8-dot single density (most compatible)
            // Mode 1 = 8-dot double density (slower, may cause timeout)
            val mode: Byte = 0 // Use single density for better compatibility
            val nL = (bytesPerRow and 0xFF).toByte()
            val nH = ((bytesPerRow shr 8) and 0xFF).toByte()
            
            Log.d(TAG, "Sending bitmap: mode=$mode (single density), bytesPerRow=$bytesPerRow, nL=$nL, nH=$nH")
            
            // Send bitmap row by row (ESC/POS requires each row to be sent separately)
            // IMPORTANT: Each ESC * command must be sent individually, not batched
            var rowsWithData = 0
            var totalDataBytes = 0
            var rowsWithDataDetails = mutableListOf<String>()
            var firstFewRowsDetails = mutableListOf<String>()
            
            Log.d(TAG, "Starting to send bitmap rows: total rows=$height, bytesPerRow=$bytesPerRow")
            
            for (row in 0 until height) {
                val rowStart = row * bytesPerRow
                val rowData = bitmapBytes.sliceArray(rowStart until (rowStart + bytesPerRow))
                
                // Check if row has any data (non-zero bytes)
                val hasData = rowData.any { it.toInt() != 0 }
                val nonZeroCount = rowData.count { it.toInt() != 0 }
                if (hasData) {
                    rowsWithData++
                    totalDataBytes += nonZeroCount
                    
                    // Store details of rows with data (limit to first 20)
                    if (rowsWithDataDetails.size < 20) {
                        val dataHex = rowData.take(16).joinToString(" ") { "%02X".format(it.toInt() and 0xFF) }
                        rowsWithDataDetails.add("Row $row: nonZero=$nonZeroCount/$bytesPerRow, hex=$dataHex")
                    }
                }
                
                // Store details of first few rows regardless of data
                if (row < 10) {
                    val dataHex = rowData.take(16).joinToString(" ") { "%02X".format(it.toInt() and 0xFF) }
                    firstFewRowsDetails.add("Row $row: hasData=$hasData, nonZero=$nonZeroCount/$bytesPerRow, hex=$dataHex")
                }
                
                // Build ESC/POS bitmap command for this row
                val command = ByteArray(5 + rowData.size)
                command[0] = 0x1B // ESC
                command[1] = 0x2A // *
                command[2] = mode
                command[3] = nL
                command[4] = nH
                System.arraycopy(rowData, 0, command, 5, rowData.size)
                
                // Verify command header
                if (row < 5) {
                    val headerHex = command.take(5).joinToString(" ") { "%02X".format(it.toInt() and 0xFF) }
                    Log.d(TAG, "Row $row command header: $headerHex (ESC * $mode nL=$nL nH=$nH)")
                }
                
                // Send row command individually
                val rowCommandString = String(command, Charsets.ISO_8859_1)
                try {
                    printApis?.ASCII_PrintString(objId, rowCommandString, "ISO-8859-1")
                } catch (e: Exception) {
                    Log.e(TAG, "Failed to send row $row", e)
                    // 如果发送失败，可能是连接断开
                    if (e.message?.contains("Broken pipe", ignoreCase = true) == true || 
                        e.message?.contains("IOException", ignoreCase = true) == true ||
                        e is java.io.IOException) {
                        Log.w(TAG, "Connection broken during row $row transmission, attempting reconnect...")
                        val reconnected = reconnectPrinter()
                        if (reconnected) {
                            Log.i(TAG, "Reconnected after row transmission error, but print job was lost")
                            promise.reject("PRINT_ERROR", "打印过程中连接断开，已重新连接，请重试打印")
                            return
                        } else {
                            promise.reject("PRINT_ERROR", "打印过程中连接断开，重新连接失败，请检查打印机状态")
                            return
                        }
                    }
                    // 其他异常继续，可能只是单行失败
                }
                
                // Add small delay every 50 rows to prevent buffer overflow
                if ((row + 1) % 50 == 0) {
                    Thread.sleep(10)
                    Log.d(TAG, "Sent $row rows, pausing...")
                }
            }
            
            Log.d(TAG, "Bitmap sent via ESC/POS command (ESC * $mode, width=$width, height=$height, $height rows)")
            Log.d(TAG, "Rows with data: $rowsWithData out of $height, total data bytes: $totalDataBytes")
            if (firstFewRowsDetails.isNotEmpty()) {
                Log.d(TAG, "First 10 rows details:")
                firstFewRowsDetails.forEach { Log.d(TAG, "  $it") }
            }
            if (rowsWithDataDetails.isNotEmpty()) {
                Log.d(TAG, "Rows with data details (first 20):")
                rowsWithDataDetails.forEach { Log.d(TAG, "  $it") }
            }
            
            // Feed paper before ending page
            Log.d(TAG, "Sending feed paper command (3 lines)...")
            printApis?.ASCII_CtrlFeedLines(objId, 3)
            Log.d(TAG, "Feed paper command sent")
            
            // Wait longer for printer to process all bitmap data before ending page
            // Bitmap data can be large and printer needs time to process it
            Log.d(TAG, "Waiting for printer to process bitmap data (2 seconds)...")
            Thread.sleep(2000) // Wait 2 seconds for printer to process bitmap data
            
            Log.d(TAG, "Ending page...")
            printApis?.CON_PageEnd(objId)
            Log.d(TAG, "CON_PageEnd sent")
            printApis?.CON_PageSend(objId)
            Log.d(TAG, "CON_PageSend sent - bitmap print job sent, waiting for completion...")
            
            Log.d(TAG, "=== Bitmap transmission summary ===")
            Log.d(TAG, "  Total rows sent: $height")
            Log.d(TAG, "  Rows with data: $rowsWithData")
            Log.d(TAG, "  Total data bytes: $totalDataBytes")
            Log.d(TAG, "  Bytes per row: $bytesPerRow")
            Log.d(TAG, "  Mode: $mode (8-dot single density)")
            Log.d(TAG, "  Printer width: $printerWidth dots")
            Log.d(TAG, "  Bitmap height: $bitmapHeight pixels")
            
            // Wait for completion with longer timeout (bitmap printing takes longer)
            val jobStatus = printApis?.CON_QueryJobStatus(objId, 30000) ?: 0 // 30 second timeout for bitmap printing
            Log.d(TAG, "Bitmap print job status: $jobStatus (0=未连接, 1=超时, 2=打印完成, 3=缺纸, 4=异常)")
            
            when (jobStatus) {
                2 -> {
                    Log.d(TAG, "✅ Bitmap print completed successfully")
                    promise.resolve(true)
                }
                3 -> {
                    Log.e(TAG, "❌ Printer out of paper")
                    promise.reject("PRINT_ERROR", "打印机缺纸，请检查纸张")
                }
                1 -> {
                    Log.w(TAG, "⚠️ Print job timeout, but data was sent. Printer may be processing...")
                    // Still resolve as data was sent - printer might be slow
                    promise.resolve(true)
                }
                0 -> {
                    Log.e(TAG, "❌ Printer not connected during bitmap print")
                    // 打印过程中检测到连接断开，尝试重新连接
                    Log.w(TAG, "Connection lost during bitmap print, attempting reconnect...")
                    val reconnected = reconnectPrinter()
                    if (reconnected) {
                        Log.i(TAG, "Reconnected after bitmap print failure, but print job was lost")
                        promise.reject("PRINT_ERROR", "打印过程中连接断开，已重新连接，请重试打印")
                    } else {
                        promise.reject("PRINT_ERROR", "打印机未连接，请检查打印机状态")
                    }
                }
                4 -> {
                    Log.e(TAG, "❌ Print job interrupted (possible paper jam)")
                    promise.reject("PRINT_ERROR", "打印任务被中断，可能卡纸，请检查打印机")
                }
                else -> {
                    Log.w(TAG, "⚠️ Unknown print job status: $jobStatus")
                    promise.resolve(true) // Resolve anyway as data was sent
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Bitmap printing error", e)
            throw e
        }
    }
    
    /**
     * Convert bitmap to monochrome byte array for thermal printer
     */
    private fun bitmapToMonochromeBytes(bitmap: Bitmap): ByteArray {
        val width = bitmap.width
        val height = bitmap.height
        val bytesPerRow = (width + 7) / 8 // Round up to nearest byte
        val totalBytes = bytesPerRow * height
        
        val bytes = ByteArray(totalBytes)
        var blackPixelCount = 0
        var sampleChecked = 0
        
        // Sample first few rows to verify conversion
        var sampleRows = 0
        var sampleRowData = mutableListOf<String>()
        
        for (y in 0 until height) {
            var rowHasData = false
            for (x in 0 until width) {
                val pixel = bitmap.getPixel(x, y)
                // For ARGB_8888, extract RGB components
                val red = Color.red(pixel)
                val green = Color.green(pixel)
                val blue = Color.blue(pixel)
                val gray = (red + green + blue) / 3
                val isBlack = gray < 200 // Use threshold 200 instead of 128 for better contrast
                
                if (isBlack) {
                    blackPixelCount++
                    rowHasData = true
                    val byteIndex = y * bytesPerRow + x / 8
                    // ESC/POS uses MSB first: bit 7 (leftmost) = pixel 0, bit 0 (rightmost) = pixel 7
                    // So for pixel at position x, we need bit (7 - (x % 8))
                    val bitIndex = 7 - (x % 8)
                    bytes[byteIndex] = (bytes[byteIndex].toInt() or (1 shl bitIndex)).toByte()
                    
                    // Log first few black pixels for debugging
                    if (blackPixelCount <= 10) {
                        Log.d(TAG, "Black pixel #$blackPixelCount: x=$x, y=$y, byteIndex=$byteIndex, bitIndex=$bitIndex, byte=${bytes[byteIndex].toInt() and 0xFF}")
                    }
                }
                
                // Sample check for first 1000 pixels
                if (sampleChecked < 1000) {
                    sampleChecked++
                }
            }
            
            // Log first few rows with data
            if (rowHasData && sampleRows < 5) {
                val rowStart = y * bytesPerRow
                val rowBytes = bytes.sliceArray(rowStart until (rowStart + bytesPerRow))
                val rowHex = rowBytes.take(8).joinToString(" ") { "%02X".format(it.toInt() and 0xFF) }
                sampleRowData.add("Row $y: $rowHex")
                sampleRows++
            }
        }
        
        Log.d(TAG, "Bitmap conversion: $blackPixelCount black pixels out of ${width * height} total pixels")
        Log.d(TAG, "Sample check: ${sampleChecked} pixels checked")
        if (sampleRowData.isNotEmpty()) {
            Log.d(TAG, "Sample rows with data (first 8 bytes each):")
            sampleRowData.forEach { Log.d(TAG, "  $it") }
        }
        
        // Verify byte array has non-zero data
        val nonZeroBytes = bytes.count { it.toInt() != 0 }
        Log.d(TAG, "Non-zero bytes in converted data: $nonZeroBytes out of ${bytes.size} (${(nonZeroBytes * 100.0 / bytes.size).toInt()}%)")
        
        // Check first few rows of converted bytes in detail
        Log.d(TAG, "First 5 rows of converted bytes (full row):")
        for (row in 0 until minOf(5, height)) {
            val rowStart = row * bytesPerRow
            val rowBytes = bytes.sliceArray(rowStart until (rowStart + bytesPerRow))
            val rowHex = rowBytes.joinToString(" ") { "%02X".format(it.toInt() and 0xFF) }
            val rowBinary = rowBytes.take(8).joinToString(" ") { 
                String.format("%8s", Integer.toBinaryString(it.toInt() and 0xFF)).replace(' ', '0')
            }
            val rowNonZero = rowBytes.count { it.toInt() != 0 }
            Log.d(TAG, "  Row $row: nonZero=$rowNonZero/$bytesPerRow, hex=$rowHex")
            if (rowNonZero > 0) {
                Log.d(TAG, "    Binary (first 8 bytes): $rowBinary")
            }
        }
        
        // Check if there's data at the beginning (left side) of the bitmap
        var leftSideDataRows = 0
        for (row in 0 until minOf(20, height)) {
            val rowStart = row * bytesPerRow
            val firstByte = bytes[rowStart]
            if (firstByte.toInt() != 0) {
                leftSideDataRows++
                if (leftSideDataRows <= 5) {
                    Log.d(TAG, "Row $row has data in first byte: 0x%02X".format(firstByte.toInt() and 0xFF))
                }
            }
        }
        Log.d(TAG, "Rows with data in first byte (left side): $leftSideDataRows out of ${minOf(20, height)}")
        
        // Verify we have some black pixels
        if (blackPixelCount == 0) {
            Log.e(TAG, "WARNING: Bitmap appears to be all white! Text may not have been drawn correctly.")
        } else {
            Log.d(TAG, "Bitmap conversion successful: $blackPixelCount black pixels found")
        }
        
        return bytes
    }
    
    private fun printStandardFormat(data: ReadableMap, promise: Promise) {
        try {
            // Check connection status before printing
            val isConnected = objId > 0
            if (!isConnected) {
                Log.e(TAG, "Printer not connected, cannot print (objId=$objId)")
                promise.reject("PRINT_ERROR", "打印机未连接")
                return
            }
            
            // Reset printer state before each print to ensure clean state
            printApis?.ASCII_CtrlReset(objId)
            
            // Build print content from data fields
            val content = StringBuilder()
            
            // Check if there's a direct "content" field (for backward compatibility)
            val directContent = data.getString("content")
            if (directContent != null && directContent.isNotEmpty()) {
                content.append(directContent)
            } else {
                // Format data fields into printable string
                // Device Information Section
                val deviceModel = data.getString("deviceModel") ?: "-"
                val deviceName = data.getString("deviceName") ?: "-"
                val deviceNumber = data.getString("deviceNumber") ?: "-"
                val recordNumber = data.getString("recordNumber") ?: "-"
                
                // Collection Record Details
                val collectionLocation = data.getString("collectionLocation") ?: "-"
                val cleaningTimes = data.getString("cleaningTimes") ?: "-"
                val airtightness = data.getString("airtightness") ?: "-"
                val gasBagCapacity = data.getString("gasBagCapacity") ?: "-"
                val samplingFlow = data.getString("samplingFlow") ?: "-"
                val samplingTime = data.getString("samplingTime") ?: "-"
                
                // Format print content - only data, no title, no section headers
                // Device Information Section
                content.append("  设备型号: $deviceModel\r\n")
                content.append("  设备名称: $deviceName\r\n")
                content.append("  设备编号: $deviceNumber\r\n")
                
                // Collection Record Details Section
                content.append("  记录编号: $recordNumber\r\n")
                content.append("  采集地点: $collectionLocation\r\n")
                content.append("  清洗次数: $cleaningTimes\r\n")
                content.append("  气密性: $airtightness\r\n")
                content.append("  气袋容量: $gasBagCapacity\r\n")
                content.append("  采样流量: $samplingFlow\r\n")
                content.append("  采样时间: $samplingTime\r\n")                      
            }
            
            val printString = content.toString()
            
            // 适配38mm x 30mm标签纸
            // 38mm在203 DPI下约为: 38mm / 25.4mm * 203 ≈ 303像素
            // 30mm在203 DPI下约为: 30mm / 25.4mm * 203 ≈ 240像素
            val printerWidth = 303 // 38mm纸张宽度（203 DPI）
            val maxPageHeight = 240 // 30mm纸张高度（203 DPI）
            val fontSize = 13f // 进一步减小字体以容纳更多内容
            
            // Don't filter empty lines - we need to preserve them for proper spacing
            val lines = printString.split("\r\n", "\n")
            
            val paint = Paint().apply {
                color = Color.BLACK
                textSize = fontSize
                typeface = Typeface.MONOSPACE
                isAntiAlias = false
            }
            
            val textMetrics = paint.fontMetrics
            // Use more accurate line height calculation
            // lineHeight should include leading space for proper line spacing
            val lineHeight = (textMetrics.bottom - textMetrics.top + textMetrics.leading).toInt()
            // Ensure minimum line height, but smaller for compact layout
            val minLineHeight = (fontSize * 1.05f).toInt() // 进一步减小行高以容纳更多内容
            val finalLineHeight = maxOf(lineHeight, minLineHeight)
            
            // Calculate actual number of lines needed (including wrapping)
            // Use printerWidth - 20 for margins (10px on each side) - 减小边距以适应小纸张
            val availableWidth = printerWidth - 20
            var actualLineCount = 0
            for (line in lines) {
                val trimmedLine = line.trim()
                if (trimmedLine.isEmpty()) {
                    actualLineCount++ // Empty lines still take space
                    continue
                }
                val textWidth = paint.measureText(trimmedLine)
                if (textWidth > availableWidth) {
                    // Count wrapped lines
                    val words = trimmedLine.split(" ")
                    var currentLine = ""
                    for (word in words) {
                        val testLine = if (currentLine.isEmpty()) word else "$currentLine $word"
                        if (paint.measureText(testLine) <= availableWidth) {
                            currentLine = testLine
                        } else {
                            if (currentLine.isNotEmpty()) {
                                actualLineCount++
                                currentLine = word
                            }
                        }
                    }
                    if (currentLine.isNotEmpty()) {
                        actualLineCount++
                    }
                } else {
                    actualLineCount++
                }
            }
            
            // 计算所需高度，确保不超过30mm纸张高度
            // 最小化边距以充分利用纸张空间
            val topPadding = 0 // 移除顶部边距，直接从顶部开始
            val bottomPadding = 2 // 最小底部边距，确保最后一行完整显示
            var calculatedHeight = (actualLineCount * finalLineHeight) + topPadding + bottomPadding
            
            // 如果内容太多，动态调整行高以适应30mm纸张
            var adjustedLineHeight = finalLineHeight
            if (calculatedHeight > maxPageHeight) {
                // 计算需要减少的行高
                val excessHeight = calculatedHeight - maxPageHeight
                val heightPerLine = excessHeight / actualLineCount
                adjustedLineHeight = maxOf(finalLineHeight - heightPerLine, (fontSize * 1.02f).toInt()) // 最小行高为字体大小的1.02倍，更紧凑
                calculatedHeight = (actualLineCount * adjustedLineHeight) + topPadding + bottomPadding
                Log.w(TAG, "Content too tall for 30mm paper. Reducing line height from $finalLineHeight to $adjustedLineHeight")
                Log.w(TAG, "Adjusted height: ${calculatedHeight}px, Max: ${maxPageHeight}px")
            }
            
            // 最终高度不能超过最大高度
            val bitmapHeight = if (calculatedHeight > maxPageHeight) {
                Log.w(TAG, "Adjusted height $calculatedHeight still exceeds max $maxPageHeight, using max height")
                Log.w(TAG, "Some content may be truncated. Consider reducing content or font size.")
                maxPageHeight
            } else {
                calculatedHeight
            }
            
            val bitmap = Bitmap.createBitmap(printerWidth, bitmapHeight, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            canvas.drawColor(Color.WHITE)
            
            // Start y position: 直接从顶部开始，使用ascent来定位基线
            // -textMetrics.ascent 给出从行顶部到基线的距离，直接使用它来最小化顶部空白
            var y = -textMetrics.ascent
            
            // Handle text wrapping for long lines to ensure content is fully visible
            // 同时检查高度限制，确保内容不超出30mm纸张
            // 使用调整后的行高
            val effectiveLineHeight = adjustedLineHeight
            for (line in lines) {
                // 检查是否还有足够空间
                if (y + effectiveLineHeight > bitmapHeight - bottomPadding) {
                    break
                }
                
                val trimmedLine = line.trim()
                if (trimmedLine.isEmpty()) {
                    y += effectiveLineHeight // Empty lines still take space
                    continue
                }
                
                // Check if line needs to be wrapped
                val textWidth = paint.measureText(trimmedLine)
                if (textWidth > availableWidth) { // Use available width with margins
                    // Split long lines into multiple lines
                    val words = trimmedLine.split(" ")
                    var currentLine = ""
                    for (word in words) {
                        val testLine = if (currentLine.isEmpty()) word else "$currentLine $word"
                        if (paint.measureText(testLine) <= availableWidth) {
                            currentLine = testLine
                        } else {
                            if (currentLine.isNotEmpty()) {
                                // 检查是否超出页面高度
                                if (y + effectiveLineHeight > bitmapHeight - bottomPadding) {
                                    break
                                }
                                canvas.drawText(currentLine, 10f, y, paint) // 10px left margin for 38mm paper
                                y += effectiveLineHeight
                            }
                            currentLine = word
                        }
                    }
                    if (currentLine.isNotEmpty() && y + effectiveLineHeight <= bitmapHeight - bottomPadding) {
                        canvas.drawText(currentLine, 10f, y, paint) // 10px left margin for 38mm paper
                        y += effectiveLineHeight
                    }
                } else {
                    // 检查是否超出页面高度
                    if (y + effectiveLineHeight > bitmapHeight - bottomPadding) {
                        break
                    }
                    canvas.drawText(trimmedLine, 10f, y, paint) // 10px left margin for 38mm paper
                    y += effectiveLineHeight
                }
            }
            
            // Use Demo's printPicture method for 38mm x 30mm paper
            val scale = 1.0f 
            val pageHeight = bitmap.height.toDouble()
            
            // 设置打印标志
            isPrinting = true
            
            try {
                // 只在发送前检查一次连接状态
                if (!checkConnectionBeforeSend()) {
                    isPrinting = false
                    promise.reject("PRINT_ERROR", "打印机连接已断开，请重新连接")
                    return
                }
                
                printApis?.CON_PageStart(objId, pageHeight)
                printApis?.DRAW_SetPhotoThreshold(objId, 128) // Default threshold (Demo uses parameter)
                printApis?.DRAW_PrintPicture(objId, bitmap, 0.0, 0.0, scale.toDouble()) // Convert scale to Double
                printApis?.CON_PageEnd(objId)
            } catch (e: Exception) {
                // 清除打印标志
                isPrinting = false
                
                // 如果在发送数据时出现异常（如 Broken pipe），标记为断开并停止发送
                Log.e(TAG, "Error during print data transmission, may be connection lost", e)
                val isConnectionError = e.message?.contains("Broken pipe", ignoreCase = true) == true || 
                                       e.message?.contains("IOException", ignoreCase = true) == true ||
                                       e is java.io.IOException ||
                                       e.message?.contains("Connection", ignoreCase = true) == true
                if (isConnectionError) {
                    // 标记为已断开，停止继续发送数据
                    isDisconnected = true
                    objId = 0
                    Log.w(TAG, "⚠️ Connection broken during print transmission, marked as disconnected")
                    promise.reject("PRINT_ERROR", "打印过程中连接断开，请重新连接打印机后重试")
                    return
                } else {
                    throw e // 重新抛出其他异常
                }
            }
            
            // Move to next label position automatically (for label paper with black marks or gaps)
            // IMPORTANT: ASCII_NextLabel must be called AFTER CON_PageEnd but BEFORE CON_PageSend
            try {
                printApis?.ASCII_NextLabel(objId)
            } catch (e: Exception) {
                // 如果是连接错误，标记为断开并停止
                val isConnectionError = e.message?.contains("Broken pipe", ignoreCase = true) == true || 
                                       e.message?.contains("IOException", ignoreCase = true) == true ||
                                       e is java.io.IOException
                if (isConnectionError) {
                    isDisconnected = true
                    objId = 0
                    isPrinting = false
                    promise.reject("PRINT_ERROR", "打印过程中连接断开，请重新连接打印机后重试")
                    return
                }
                // Fallback: use minimal feed lines if NextLabel is not supported
                printApis?.ASCII_CtrlFeedLines(objId, 5)
            }
            
            // Send the page data (this includes the NextLabel command)
            try {
                printApis?.CON_PageSend(objId)
            } catch (e: Exception) {
                // 清除打印标志
                isPrinting = false
                
                // 如果发送数据时出现异常（如 Broken pipe），标记为断开并停止
                Log.e(TAG, "Error sending page data, may be connection lost", e)
                val isConnectionError = e.message?.contains("Broken pipe", ignoreCase = true) == true || 
                                       e.message?.contains("IOException", ignoreCase = true) == true ||
                                       e is java.io.IOException ||
                                       e.message?.contains("Connection", ignoreCase = true) == true
                if (isConnectionError) {
                    // 标记为已断开，停止继续发送数据
                    isDisconnected = true
                    objId = 0
                    Log.w(TAG, "⚠️ Connection broken during CON_PageSend, marked as disconnected")
                    promise.reject("PRINT_ERROR", "打印过程中连接断开，请重新连接打印机后重试")
                    return
                } else {
                    throw e // 重新抛出其他异常
                }
            }
            
            // 数据已发送，立即返回成功，不等待打印完成（打印机会在后台处理）
            // 这样可以大大提升用户体验，避免长时间等待
            isPrinting = false
            promise.resolve(true)
            return
            
            // 1. Initialize printer (reset and set density)
            // Match Demo's approach: set density to 6 (Demo uses printDensity: 6)
            Log.d(TAG, "Initializing printer...")
            printApis?.CON_PageStart(objId)
            
            // Reset printer state
            printApis?.ASCII_CtrlReset(objId)
            Log.d(TAG, "Printer reset sent")
            
            // Set print density (1=heat level, 6=density level) - Match Demo's density 6
            printApis?.ASCII_SetDensity(objId, 1, 6)
            Log.d(TAG, "Print density set to (1, 6) - matching Demo")
            
            // Try setting character size to ensure text is visible
            // ESC ! n - Set character size (n = width*16 + height)
            // 0x00 = normal, 0x11 = double width and height
            try {
                val charSizeCommand = byteArrayOf(0x1B, 0x21, 0x00.toByte()) // ESC ! 0 = normal size
                printApis?.ASCII_PrintString(objId, String(charSizeCommand, Charsets.ISO_8859_1), "ISO-8859-1")
                Log.d(TAG, "Character size set to normal (ESC ! 0)")
            } catch (e: Exception) {
                Log.w(TAG, "Failed to set character size", e)
            }
            
            // Try setting double width and height for better visibility
            try {
                val charSizeCommand2 = byteArrayOf(0x1B, 0x21, 0x11.toByte()) // ESC ! 0x11 = double width and height
                printApis?.ASCII_PrintString(objId, String(charSizeCommand2, Charsets.ISO_8859_1), "ISO-8859-1")
                Log.d(TAG, "Character size set to double (ESC ! 0x11)")
            } catch (e: Exception) {
                Log.w(TAG, "Failed to set double character size", e)
            }
            
            // Small delay to ensure initialization completes
            Thread.sleep(100)
            
            // 2. Print content
            // Try sending simple ASCII text first to verify printer supports text mode
            Log.d(TAG, "Sending print content...")
            Log.d(TAG, "Original content length: ${printString.length}")
            Log.d(TAG, "Original content preview: ${printString.take(100)}")
            
            // First, send a simple ASCII test string to verify text printing works
            try {
                val testString = "TEST PRINT 123\r\n"
                Log.d(TAG, "Sending test ASCII string: $testString")
                printApis?.ASCII_PrintString(objId, testString, "ASCII")
                Log.d(TAG, "Test ASCII string sent successfully")
                Thread.sleep(50) // Small delay between prints
            } catch (e: Exception) {
                Log.e(TAG, "Failed to send test ASCII string", e)
            }
            
            // Then send the actual content with multiple encoding attempts
            var textSent = false
            val encodings = listOf("gb2312", "GBK", "UTF-8", "ASCII")
            
            for (encoding in encodings) {
                if (textSent) break
                try {
                    Log.d(TAG, "Attempting to print with encoding: $encoding")
                    // For ASCII encoding, convert non-ASCII chars to '?'
                    val contentToPrint = if (encoding == "ASCII") {
                        printString.map { if (it.code < 128) it else '?' }.joinToString("")
                    } else {
                        printString
                    }
                    printApis?.ASCII_PrintString(objId, contentToPrint, encoding)
                    Log.d(TAG, "Text sent successfully with encoding: $encoding")
                    textSent = true
                    Thread.sleep(50) // Small delay
                } catch (e: Exception) {
                    Log.w(TAG, "Failed to print with encoding $encoding", e)
                }
            }
            
            if (!textSent) {
                Log.e(TAG, "Failed to send text with all encoding methods")
            }
            
            // 3. Feed paper (Demo sends [27, 74, 0] which is ESC J 0 - feed 0 lines)
            // We'll use feed lines instead for better compatibility
            printApis?.ASCII_CtrlFeedLines(objId, 3)
            Log.d(TAG, "Feed paper command sent (3 lines)")
            
            // 4. Send cut command BEFORE PageEnd (Demo sends [27, 105] which is ESC i - full cut)
            // Add cut command to print content so it's sent with the page
            try {
                val cutCommand = byteArrayOf(0x1B, 0x69) // ESC i
                printApis?.ASCII_PrintString(objId, String(cutCommand, Charsets.ISO_8859_1), "ISO-8859-1")
                Log.d(TAG, "Cut command sent (ESC i) - before PageEnd")
            } catch (e: Exception) {
                Log.w(TAG, "Failed to send cut command, continuing anyway", e)
            }
            
            // 5. End page and send
            printApis?.CON_PageEnd(objId)
            printApis?.CON_PageSend(objId)
            
            Log.d(TAG, "Print commands executed: CON_PageStart -> ASCII_CtrlReset -> ASCII_SetDensity(6) -> ASCII_PrintString -> ASCII_CtrlFeedLines -> CON_PageEnd -> CON_PageSend -> ESC_i")
            
            // 4. Wait for print job to complete (with timeout)
            try {
                Log.d(TAG, "Waiting for print job to complete...")
                val jobStatus = printApis?.CON_QueryJobStatus(objId, 5000) ?: 0 // 5 second timeout
                Log.d(TAG, "Print job status: $jobStatus (0=未连接, 1=超时, 2=打印完成, 3=缺纸, 4=异常)")
                
                when (jobStatus) {
                    2 -> {
                        Log.d(TAG, "Print job completed successfully")
                        promise.resolve(true)
                    }
                    3 -> {
                        Log.e(TAG, "Printer out of paper")
                        promise.reject("PRINT_ERROR", "打印机缺纸，请检查纸张")
                    }
                    1 -> {
                        Log.w(TAG, "Print job timeout, but data may have been sent")
                        promise.resolve(true) // Still resolve as data was sent
                    }
                    0 -> {
                        Log.e(TAG, "Printer not connected during print job")
                        // 打印过程中检测到连接断开，尝试重新连接
                        Log.w(TAG, "Connection lost during print, attempting reconnect...")
                        val reconnected = reconnectPrinter()
                        if (reconnected) {
                            Log.i(TAG, "Reconnected after print failure, but print job was lost")
                            promise.reject("PRINT_ERROR", "打印过程中连接断开，已重新连接，请重试打印")
                        } else {
                            promise.reject("PRINT_ERROR", "打印机未连接，请检查打印机状态")
                        }
                    }
                    4 -> {
                        Log.e(TAG, "Print job interrupted")
                        promise.reject("PRINT_ERROR", "打印任务被中断")
                    }
                    else -> {
                        Log.w(TAG, "Unknown print job status: $jobStatus")
                        promise.resolve(true) // Resolve anyway as data was sent
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed to query job status, assuming print was sent", e)
                // If query fails, assume data was sent successfully
                promise.resolve(true)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Standard print error", e)
            promise.reject("PRINT_ERROR", e.message ?: "打印失败")
        }
    }
    
    @ReactMethod
    fun checkManageStoragePermission(promise: Promise) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            promise.resolve(Environment.isExternalStorageManager())
        } else {
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun requestManageStoragePermission(promise: Promise) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            try {
                val intent = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION)
                val uri = Uri.fromParts("package", reactContext.packageName, null)
                intent.data = uri
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                reactContext.startActivity(intent)
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("PERMISSION_ERROR", e.message)
            }
        } else {
            promise.resolve(true)
        }
    }

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val action = intent.action
            if (BluetoothDevice.ACTION_FOUND == action) {
                val device: BluetoothDevice? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    // API 33+ 使用类型安全的版本
                    intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
                } else {
                    // API < 33 使用旧方法
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
                }
                device?.let {
                    if (!foundDevices.contains(it)) {
                        foundDevices.add(it)
                        val params = Arguments.createMap()
                        params.putString("name", it.name)
                        params.putString("address", it.address)
                        Log.d(TAG, "Device found: ${it.name} - ${it.address}")
                        sendEvent("DeviceFound", params)
                    }
                }
            }
        }
    }

    /**
     * 注册蓝牙断开连接监听器
     */
    private fun registerDisconnectionReceiver(deviceAddress: String) {
        try {
            // 先取消之前的注册（如果存在）
            unregisterDisconnectionReceiver()
            
            disconnectionReceiver = object : BroadcastReceiver() {
                override fun onReceive(context: Context, intent: Intent) {
                    val action = intent.action
                    if (BluetoothDevice.ACTION_ACL_DISCONNECTED == action) {
                        val device: BluetoothDevice? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            // API 33+ 使用类型安全的版本
                            intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
                        } else {
                            // API < 33 使用旧方法
                            @Suppress("DEPRECATION")
                            intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
                        }
                        device?.let {
                            val address = it.address
                            // 检查是否是当前连接的打印机
                            if (address == deviceAddress || address == printPort.toString()) {
                                Log.w(TAG, "⚠️ Printer disconnected: $address")
                                // 标记为已断开
                                isDisconnected = true
                                // 清除连接ID
                                objId = 0
                                // 停止打印标志
                                isPrinting = false
                                
                                // 发送断开事件到React Native
                                val params = Arguments.createMap()
                                params.putString("address", address)
                                params.putString("name", it.name ?: "")
                                sendEvent("PrinterDisconnected", params)
                                
                                Log.i(TAG, "Printer disconnection handled, stopped sending data")
                            }
                        }
                    }
                }
            }
            
            // 注册监听器
            val filter = IntentFilter(BluetoothDevice.ACTION_ACL_DISCONNECTED)
            reactContext.registerReceiver(disconnectionReceiver, filter)
            Log.d(TAG, "Registered disconnection receiver for device: $deviceAddress")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to register disconnection receiver", e)
        }
    }
    
    /**
     * 取消注册蓝牙断开连接监听器
     */
    private fun unregisterDisconnectionReceiver() {
        try {
            disconnectionReceiver?.let {
                reactContext.unregisterReceiver(it)
                disconnectionReceiver = null
                Log.d(TAG, "Unregistered disconnection receiver")
            }
        } catch (e: IllegalArgumentException) {
            // Receiver not registered, ignore
            Log.d(TAG, "Disconnection receiver was not registered")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to unregister disconnection receiver", e)
        }
    }
    
    /**
     * 检查连接状态，如果已断开则返回false
     * 优化：只检查标志和objId，不进行状态查询（避免延迟）
     */
    private fun checkConnectionBeforeSend(): Boolean {
        if (isDisconnected || objId <= 0) {
            return false
        }
        return true
    }

    private fun sendEvent(eventName: String, params: WritableMap?) {
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(eventName, params)
    }
    
    private fun ensureLogDir() {
        try {
            val logDir = File(Environment.getExternalStorageDirectory(), "print/log")
            if (!logDir.exists()) {
                val created = logDir.mkdirs()
                Log.d(TAG, "Created log dir: $created, path: ${logDir.absolutePath}")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to create log dir", e)
        }
    }
}
