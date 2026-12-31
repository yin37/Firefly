---
title: 从卷积到 ViT：图像表征学习的范式更替
published: 2026-12-31
updated: 2026-12-31
description: "卷积网络把局部性、平移等变性等先验写进架构；ViT 把它们拆掉，改用数据规模与训练策略去补。归纳偏置并没有消失，只是从网络结构搬进了训练流程与数据配置。"
tags: [深度学习, 计算机视觉, Transformer, ViT, 卷积神经网络]
category: 学习
pinned: false
draft: false
hidden: false
deleted: false
password: ''
passwordHint: ''
---

> 这是《人工智能概述》课程期末论文的博客版。

## 摘要

图像表征学习近三十年经历了两次架构层面的更替。1998 年，LeCun 等把卷积、权值共享与梯度反向传播组合成 LeNet-5，网络第一次可以直接在像素上训练，特征也不再由人手工设计。2012 年 AlexNet 在 ImageNet 上的成绩，把这条路线推成了计算机视觉的主流。三年后 ResNet 用残差连接化解了深层网络的退化问题，卷积网络在检测、分割等任务上的生态随之完备。2020 年以后轮到视觉 Transformer（Vision Transformer，ViT）：图像被切成块序列，自注意力负责全局建模，数据充足时它的精度超过同等规模的卷积网络。这次更替的实质是归纳偏置的转移。卷积网络把局部性、平移等变性等先验直接写进架构，换来样本效率与部署便利；ViT 把同样的先验拆掉，改用数据规模与训练策略去补，换来全局依赖建模与跨模态扩展。假设并没有消失，它离开了网络结构，搬进了训练流程与数据配置。这条判断有边界：在标注稀缺的专业领域，把先验装回架构反而更划算。

**关键词**：图像表征学习；卷积神经网络；视觉 Transformer；归纳偏置；自注意力

---

## 1 引言

“让机器看懂图像”在很长一段时间里被当作特征工程问题处理。二十世纪九十年代之前，识别系统能走多远，基本取决于研究者能否替某个类别想出足够有区分度的描述子。SIFT 的尺度不变特征、HOG 的梯度方向直方图、各种纹理与颜色统计量，都是这类努力的产物。它们共享一个前提：什么特征有用由人判断，设计者关于图像的先验是既定条件，不是可学习的对象。这个前提到 1998 年才被松动。LeCun 等的 LeNet-5 把卷积核的参数交给梯度下降[1]，人退回到只管结构形式的位置。

此后二十多年的技术变迁，表面看是网络一次次加深、模块一次次替换，背后争的其实是同一个问题：**关于图像的先验知识，多少该写进架构，多少该留给数据去决定**。卷积网络的答案偏保守。局部连接、权值共享、多层堆叠带来的平移等变性，都是对自然图像统计规律的人工承诺，代价是网络只看得到有限邻域。ViT 的答案偏开放：图像被切成互不相邻的块，谁与谁相关交由自注意力自己判断[7]。两条路线并非彼此替代的两个时代。张珂等[2]把深度卷积网络分为经典、注意力机制、轻量级与神经架构搜索四类，曹家乐等[3]按锚点框、无锚点框与端到端预测梳理检测方法；两篇综述的分类维度并不相同：前者按架构类型划分，后者按检测流程的组织方式划分。差别之下被反复调整的仍是同一批设计选择：卷积核看多大范围、堆多少层、层与层之间怎么连。

讨论顺着这条权衡展开。前半部分处理偏置如何被编码、又如何被拆除：第 2 节整理卷积范式的建立过程与它所依赖的归纳偏置，第 3 节说明 ViT 拆除这些偏置的方式与代价。后半部分处理偏置去了哪里、判断到哪里为止：第 4 节把讨论推进到数据规模、训练策略与混合架构，第 5 节以遥感影像解译为专业领域的例子检验适用边界，第 6 节讨论架构选择对部署与可信性的连带影响，第 7 节总结。

## 2 从人工特征到卷积网络：归纳偏置的编码

### 2.1 卷积结构的三个承诺

LeNet-5 的贡献不止于“用了卷积”。它同时引入三项相互配合的设计[1]。第一项是局部感受野：每个神经元只看输入的一小块区域，这对应了图像中相邻像素相关性随距离衰减这一经验事实。第二项是权值共享，同一个卷积核在整幅图上滑动，参数量因此与图像尺寸脱钩。第三项是下采样与多层堆叠，网络的抽象逐层递进，有效感受野随之扩大。三者叠加，等于押下一个强假设：某个局部模式不论出现在图的哪个位置，都应当被同样地检测到。平移等变性就是这样被工程化的。这三项设计合起来，既决定了模型能看多远，也决定了它需要多少数据与算力才训得动。

这组设计之所以被接受，与当时的硬件条件直接相关。全连接网络处理一张 28×28 的手写数字已需数万参数，换成百万像素的自然图像，参数量立刻失控；权值共享把参数从“与像素数相乘”压成“与卷积核大小相乘”，训练在数据有限的年代才成为可能。此后十余年，卷积网络在邮政分拣、银行票据识别这类窄任务上陆续落地。它离通用视觉方案还有距离，卡住它的是数据规模与算力。

### 2.2 深度与残差

2012 年 AlexNet[8]把网络推到 8 层，配合 ReLU 激活、重叠池化与 GPU 并行训练，在 ImageNet 大规模视觉识别挑战赛（ILSVRC）上把前五错误率从次优方法的 26.2% 压到 15.3%。单次比赛的胜负并非重点。它证明的是“从像素端到端学习表征”在通用图像分类上可行，人工设计特征由此让出了主导位置。

加深随即撞上了新障碍。VGG[9]用连续的 3×3 卷积堆叠到 16 至 19 层，既证明“深度本身”能换来性能，也暴露了训练上的困难。He 等[10]随后给出了诊断：问题不在过拟合，而在退化——网络继续加深，训练误差反而上升，说明优化过程本身存在问题。残差连接的解法是把每层的学习目标从“完整映射”换成“残差映射”，恒等映射于是成了容易学到的解，上百层网络也能稳定训练下去。形式上只多了一条跳连，实际上解决了深度方向的可优化性，此后检测与分割网络共用这一骨架，不必各自另造。

### 2.3 卷积范式的完整生态与内在限制

到 2017 年前后，卷积网络已经从骨干一路铺到各类任务。Girshick 等[11]的 R-CNN 用候选区域加卷积特征替代了手工描述子；Ren 等[12]的 Faster R-CNN 再把候选生成交给区域提议网络去学；Redmon 等[13]的 YOLO 干脆把检测改写成单次回归，让出一部分精度换取实时性。He 等[14]的 Mask R-CNN 在 Faster R-CNN 上并联一条掩膜分支，实例分割就此并入同一框架。分割方向的进展可见 Minaee 等[15]的综述：卷积像素标注网络与编码器—解码器结构已是其中成熟的两支。“卷积骨干加任务头”由此成为标准做法。

把前面提到的代表模型按发表年份与技术路线排开，两条路线的交替与分界一目了然（图 1）。

![图 1 两条路线的交替：上车道为卷积范式（先验内建），下车道为注意力范式（先验外移）](./images/vit-fig1-evolution.png)

*图 1　按发表年份排开的代表模型：卷积范式与注意力范式的交替（示意，非实测）*

卷积的结构性限制此时也显现出来。一头是感受野的增长方式：堆叠卷积层确实能扩大有效感受野，但增长是局部的、逐层的，相距较远的两块区域需要经过许多层间接传递才能建立关联，长程建模并不经济。另一头是权值共享自带的位置无关性。同一个卷积核在哪都给出同样的响应，“猫在图像任何位置都该被认出”靠的正是这一点；可一旦判别依赖位置关系，这条性质就变成了信息损失——遥感影像里“紧邻水体的人工建筑物”便是一例。两条限制在当时的综述里已有迹可循。Minaee 等[15]把深度学习分割方法按卷积像素标注网络、编码器—解码器、多尺度金字塔、循环网络、视觉注意力与对抗生成六类梳理，Khan 等[29]则按年代与设计思路梳理卷积架构的谱系。前者的分类里，视觉注意力已经单列一类——补长程依赖的需求，在卷积范式内部就已出现。

国内综述的诊断偏向工程侧。张珂等[2]指出这类模型仍以有监督分类为主、受数据集质量与规模的限制，速度与资源消耗也不理想；曹家乐等[3]把检测流程拆成数据预处理、检测网络、标签分配与损失计算几个环节，改进分散在整条流程上，而不集中在某一模块。结构上的两条限制与这些工程侧的问题叠在一起，构成了后来更换架构的直接动因。

## 3 视觉 Transformer：偏置的拆除

### 3.1 从序列建模借来的结构

Transformer 是为机器翻译提出的，核心是自注意力：序列里每个位置都与其余所有位置算一遍相关性权重，再按权重汇总信息，全局交互在一层之内就完成了[16]。卷积的邻域是固定的，自注意力的“邻域”由数据给出，权重跟着输入内容走。这对视觉任务有吸引力：若能搬进图像，长程依赖就不必再靠堆层数间接获得。

完成这次迁移的是 Dosovitskiy 等[7]的 ViT。图像先被切成固定大小的块（原论文取 16×16），每块展平、线性投影成向量，得到一串“视觉词元”；再补上一个供分类用的可学习词元，一并送进标准 Transformer 编码器。自注意力本身不含顺序信息，位置编码以可学习向量的形式加到词元上。整个模型对图像的二维结构几乎没有作显式假设，局部性与平移等变性被彻底放弃。

自注意力的权重结构可以直观地看成一张矩阵：全局注意力下，任意两块之间都有非零权重；把连接限制在窗口内，矩阵就退化为分块对角，局部性由此回到结构中（图 2）。

![图 2 注意力权重矩阵：(a) 全局注意力，(b) 窗口注意力](./images/vit-fig2-attention.png)

*图 2　全局注意力与窗口注意力的权重结构对照*

### 3.2 代价：数据、训练与分辨率

放弃先验当然有代价。ViT 原论文的实验显示：只在 ImageNet 规模（约百万张图像）上训练时，它的精度低于同等算力下的 ResNet；换成 JFT-300M 这类规模的数据先做预训练再迁移，领先才出现[7]。卷积网络由结构直接获得的那部分信息，ViT 需要用更多数据重新学一遍。这也解释了 ViT 为何拖到 2020 年之后才普及——它要的两样东西，大规模数据与并行算力，此前刚刚凑齐。

另一项成本在计算复杂度上。自注意力的计算量随词元数平方增长，分辨率一高，词元数跟着涨，开销上升得更快（图 3(a)）。此后的改造沿两条路走。一条是给注意力加约束：Swin Transformer 把注意力关进移位窗口，再在层级结构中逐级合并窗口，局部性回来了，跨窗口交互也留着[17]；PVT 把金字塔结构搬进 Transformer，为密集预测提供多尺度特征[18]。另一条是直接改算子以省显存，例如 Dao 等[19]提出的 IO 感知精确注意力实现。

### 3.3 位置信息的再引入

位置编码值得单独拿出来说。ViT 用的是可学习的一维位置向量，位置概念完全靠训练数据建立，正好与卷积的平移等变相对照。Liu 等[17]的相对位置偏置、PVT[18]的金字塔先验，说到底都是在把拆掉的空间假设用更柔和的方式装回去。位置编码的处理方式，就是把拆掉的空间假设重新装回去的最直接一例。

两类架构的差别集中在六个设计变量上（表 1）。ViT 拆掉的每一项先验，都能在表里找到对应的替代方案或补偿设计——这正是“偏置不会被消灭、只会被重新安置”的具体形态。

**表1 两类架构在归纳偏置上的设计对照**

| 设计变量 | 卷积网络 | 视觉 Transformer | 偏置的去向 |
| --- | --- | --- | --- |
| 交互范围 | 局部感受野，邻域大小由卷积核尺寸决定 | 全局自注意力，任意两块直接交互 | 局部性先被拆除，后由窗口注意力局部补回 |
| 权值约束 | 卷积核在整幅图上共享 | 每个图像块独立线性投影 | 平移等变不再由结构保证 |
| 位置信息 | 隐含于卷积与池化的结构之中 | 需显式位置编码注入 | 先验由结构转为可学习参数 |
| 多尺度层次 | 步长与池化逐级降低分辨率 | 原始 ViT 各层分辨率保持不变 | 层次结构需另行设计补回 |
| 单层计算量 | 随空间尺寸线性增长 | 随词元数平方增长 | 全局建模的代价被显式暴露 |
| 数据需求 | 中等，小样本亦可训练 | 大，需大规模预训练或强增广 | 用数据与训练配方替代结构先验 |

## 4 偏置的转移：数据、训练策略与混合架构

### 4.1 架构之外的先验

若把“归纳偏置”窄化为网络结构的性质，ViT 的成功看上去就是先验的净减少。实情不是这样。ViT 赖以立足的 JFT-300M 量级预训练，本身就是一种数据先验，它假定自然图像的视觉世界可以被大规模采集充分覆盖。标准训练配方里还有一大批工程设定：强数据增强（RandAugment、Mixup[20]、CutMix）、随机深度、长周期训练、蒸馏。

Touvron 等[21]的 DeiT 已经说明，只有 ImageNet 时，靠强增强加蒸馏，ViT 也能拿到可竞争的精度，不必依赖超大规模外部数据。那么“数据依赖”并非不可缓解，只是缓解的手段落在训练流程里，不在网络结构上。数据增广为这一判断提供了更直接的证据。马岽奡等[4]把图像增广方法分为单数据变形、多数据混合、学习数据分布与学习增广策略四类，其结论是增广能缓解训练数据不足带来的过拟合，并进一步提高模型精度。从归纳偏置的角度看，增广做的是用人为设计的变换把训练分布撑开——先验并没有消失，只是从卷积核搬进了增广策略。

再往前一步可以问：卷积的先验到底有多必要？Liu 等[22]的 ConvNeXt 把 Transformer 时代的设计元素（大核卷积、LayerNorm、GELU、倒瓶颈结构）搬回纯卷积网络，在 ImageNet 上拿到了与 Swin 同量级的结果。这说明挂在 Transformer 架构名下的性能提升，有相当一部分其实来自训练方法与规模配置的同步改进。反过来也成立：数据有限、算力受限的场合，卷积的样本效率优势依然牢靠。

### 4.2 自监督与表征的可迁移性

ViT 带出的另一个后果，是把视觉表征学习推向了自监督。He 等[23]的 MoCo 用动量编码器与队列维护负样本，对比学习因此不再依赖超大 batch；He 等[24]的 MAE 把图像块随机遮掉再让模型重建，遮挡比例取到 75%，模型被迫去抓整体结构，训练效率远高于逐像素对比。Caron 等[25]的 DINO 给出了另一个观察：自监督 ViT 的特征本身就带有语义分割的信息，这一现象在有监督 ViT 与卷积网络上都不那么明显；同一批特征直接做最近邻分类，小模型上就能到 78.3% 的 ImageNet 准确率。这些结果的分量在于，表征的通用性开始与具体任务脱钩。一个在无标注图像上预训练好的骨干，可以迁到检测、分割、深度估计，微调成本随之大幅下降。

### 4.3 从视觉骨干到通用分割

这条趋势在 Kirillov 等[26]的 Segment Anything（SAM）里体现得最完整。SAM 在十亿量级的掩膜数据上训练，靠提示（点、框、掩膜）驱动分割，“分割”于是从按类别划分的任务转为由提示驱动的通用任务。其技术路线不是某一次架构创新，而是数据采集回路、模型规模与提示接口三者的拼合；能拼成，前提之一是骨干网络在大规模训练下足够稳，SAM 用的正是 ViT 类编码器。架构更替的终点常常不是替换，而是重新分工：骨干越来越通用，任务知识被挪到提示与数据那一侧。

### 4.4 检测范式的连带变化

Carion 等[28]的 DETR 是同一逻辑在检测任务上的延伸。候选框生成、非极大值抑制这些手工组件被一并去掉，检测被改写成集合预测：Transformer 解码器直接输出目标集合，损失由二分图匹配定义。检测流程里残存的人工规则因此又被压缩一层，代价是收敛慢、对小目标不友好，后续工作大抵都在补这两处。它与分类领域的 ViT 化，是同一条方向上的两支。Han 等[27]的综述按骨干网络、中高层视觉、低层视觉与视频处理四类梳理视觉 Transformer，另单列高效实现一支，并指出这类模型对视觉专用归纳偏置的需求明显低于卷积网络。

把 3.2 节的计算代价与本节的数据代价放在同一张图上，替代关系就落到了两个坐标轴上（图 3）。

![图 3 计算代价与数据代价的对照](./images/vit-fig3-tradeoff.png)

*图 3　替代关系的两个坐标轴：计算代价（a）与数据充裕度（b）*

## 5 判断的边界：遥感影像解译中的检验

这些判断都建立在自然图像基准上。外推到专业领域之前，得先看看差在哪里。遥感影像与自然图像的系统性差异不小：成像方式多（多光谱、高光谱、合成孔径雷达），尺度跨度大（同一场景里既有米级地物也有公里级区域），视角固定为俯视；地物类别分布还高度不均衡，标注成本高，且依赖专业判读。Zhu 等[30]的综述分析了深度学习用于遥感数据分析时的若干挑战，并主张遥感学者把领域专业知识带进模型，而不是把它当成黑箱直接套用。Ma 等[31]的元分析覆盖两百余项研究，按研究对象、所用模型、影像空间分辨率、研究区类型与达到的分类精度逐项统计，据此勾出这一领域的方法分布与精度区间。两件事叠在一起，构成一个现实约束：方法的可用性取决于数据条件，而数据恰恰是最难补齐的一环。

ViT 的“数据饥渴”在这样的条件下就成了实际障碍。可行的迁移办法有三类。一是拿自然图像预训练权重做初始化，再用少量遥感数据微调。二是改用自监督预训练，吃海量无标注影像。三是留住卷积的局部性，只在深层引入全局注意力。Swin、PVT 这类层次化设计因此在遥感里更常见：它们同时给多尺度特征，又把高分辨率的开销压了下去。邓良剑等[6]梳理的 7 种代表性全色锐化方法全部基于卷积网络，并在统一数据集上做了公平比较，可见这一任务上卷积仍是主流。全色锐化要把高空间分辨率与高光谱分辨率两类影像融合到同一网格上，对像素级配准的依赖很强；局部性与平移等变恰是这类任务需要的先验，把空间假设写进结构，比让模型从数据里自己学更省样本。“偏置释放”在专业领域因此不是单向进步。领域数据不足时，把先验装回架构反而是理性选择。

三类办法各有明确的适用条件，条件与代价并排列出之后，各自的适用面就清楚了（表 2）。

**表2 遥感场景下三类迁移策略的适用条件**

| 策略 | 做法 | 适用条件 | 主要代价 |
| --- | --- | --- | --- |
| 自然图像预训练后微调 | 以 ImageNet 或 JFT-300M 权重初始化，再以少量标注微调 | 目标域与自然图像分布接近；标注样本在数十至数百量级 | 域差异明显时出现负迁移 |
| 自监督预训练 | 在海量无标注影像上做掩膜重建或对比学习 | 无标注影像充足、标注稀缺 | 预训练算力与工程成本高 |
| 保留局部性 | 采用层次化窗口注意力或纯卷积骨干 | 高分辨率、样本量有限、需精确配准 | 放弃一部分全局建模能力 |

遥感领域还有一条经验关乎可解释性。卷积网络的特征图能按感受野回溯到具体地物；注意力权重虽然提示了“模型看了哪里”，权重高低却不等价于因果贡献。土地覆盖核查、灾害评估这类要求给出判定依据的场景，对这个区别格外敏感，它直接决定模型能不能被采用。架构选择在专业领域因此既是工程问题，也是合规问题。

人机接口一侧也有同样的逻辑。陶建华等[5]把多模态人机交互的现状梳理为大数据可视化交互、声场感知交互、混合现实实物交互、可穿戴交互与人机对话交互五条线，并把高效模态组合、设备小型化、跨设备分布式与开放环境下的鲁棒性列为趋势。视觉在其中只是多模态之一，它的输出要与语音、触控配合才谈得上可用，评价标准也就不止于分类精度。架构选择的影响不止于模型内部，它会顺着接口传到使用者那一端。

## 6 架构选择的连带影响

最直观的一项差异是计算成本。自注意力的平方复杂度使高分辨率推理的开销迅速上升。Dao 等[19]提出的 FlashAttention 一类工作靠优化显存读写把常数项压下去，渐进复杂度并没有动。卫星影像、医学影像这类大尺寸输入受此约束尤为明显：以 1080p 影像、16×16 分块计，一张图切出八千余个词元，是 224×224 输入的四十倍，按平方关系折算，注意力开销便到千倍量级。卷积网络的复杂度随分辨率线性增长，同样的输入换成卷积骨干，成本只按像素数增加，落到边缘设备上更容易部署。

可解释性方面，ViT 的注意力图给出了直观、也容易被误读的可视化。Caron 等[25]发现自监督 ViT 的特征带有明确的语义分割信息，这类结果常被引来当作“ViT 更懂对象”的证据。问题在于，注意力权重反映的是信息路由，不是因果归因，径直用作解释依据就有过度解读的风险。需要审计的场景里，注意力可视化只能作为辅助材料。

鲁棒性方面，现有证据不足以支撑“某种架构天然更稳”这类结论。预训练充分时，ViT 对常见损坏与分布偏移确实更稳健，数据一紧，这一优势随即消失；Mixup[20]一类训练策略对两种架构都管用。鲁棒性的来源更多在训练分布与数据增强，不在架构本身。

## 7 结语

图像表征学习这三十年，可以读成一场关于“先验放在哪里”的持续调整。卷积网络把局部性、平移等变与层次结构写进架构，用样本效率换来性能上限；ViT 把这些假设拆掉，再拿数据规模、训练配方与蒸馏补回去，换来全局建模与跨任务扩展；ConvNeXt 则说明，训练策略趋同之后，两条路线之间的距离比表面上更近。贯穿全程的规律只有一条：假设不会消失，它只会从网络结构迁到数据配置与训练流程，迁往哪边取决于领域数据的丰裕程度。

同一条线索解释了两件事：同一个架构为何在自然图像上领先、到了标注稀缺的遥感影像上却可能落后；近年来的进展为何越来越多地出在数据引擎、训练配方与接口设计上，而不是单纯的模块创新。真正待解的也不是“卷积还是注意力”的取舍，而是模型能否在数据不足的领域自己判断该装回多少先验。

---

## 参考文献

- [1] LECUN Y, BOTTOU L, BENGIO Y, et al. Gradient-based learning applied to document recognition[J]. Proceedings of the IEEE, 1998, 86(11): 2278-2324. DOI: 10.1109/5.726791.

- [2] 张珂, 冯晓晗, 郭玉荣, 等. 图像分类的深度卷积神经网络模型综述[J]. 中国图象图形学报, 2021, 26(10): 2305-2325. DOI: 10.11834/jig.200302.

- [3] 曹家乐, 李亚利, 孙汉卿, 等. 基于深度学习的视觉目标检测技术综述[J]. 中国图象图形学报, 2022, 27(6): 1697-1722. DOI: 10.11834/jig.220069.

- [4] 马岽奡, 唐娉, 赵理君, 等. 深度学习图像数据增广方法研究综述[J]. 中国图象图形学报, 2021, 26(3): 487-502. DOI: 10.11834/jig.200089.

- [5] 陶建华, 巫英才, 喻纯, 等. 多模态人机交互综述[J]. 中国图象图形学报, 2022, 27(6): 1956-1987. DOI: 10.11834/jig.220151.

- [6] 邓良剑, 冉燃, 吴潇, 等. 遥感图像全色锐化的卷积神经网络方法研究进展[J]. 中国图象图形学报, 2023, 28(1): 57-79. DOI: 10.11834/jig.220540.

- [7] DOSOVITSKIY A, BEYER L, KOLESNIKOV A, et al. An image is worth 16x16 words: Transformers for image recognition at scale[C]//International Conference on Learning Representations (ICLR). 2021. arXiv: 2010.11929.

- [8] KRIZHEVSKY A, SUTSKEVER I, HINTON G E. ImageNet classification with deep convolutional neural networks[J]. Communications of the ACM, 2017, 60(6): 84-90. DOI: 10.1145/3065386.

- [9] SIMONYAN K, ZISSERMAN A. Very deep convolutional networks for large-scale image recognition[C]//International Conference on Learning Representations (ICLR). 2015. arXiv: 1409.1556.

- [10] HE K, ZHANG X, REN S, et al. Deep residual learning for image recognition[C]//2016 IEEE Conference on Computer Vision and Pattern Recognition (CVPR). 2016: 770-778. DOI: 10.1109/CVPR.2016.90.

- [11] GIRSHICK R, DONAHUE J, DARRELL T, et al. Rich feature hierarchies for accurate object detection and semantic segmentation[C]//2014 IEEE Conference on Computer Vision and Pattern Recognition (CVPR). 2014: 580-587. DOI: 10.1109/CVPR.2014.81.

- [12] REN S, HE K, GIRSHICK R, et al. Faster R-CNN: Towards real-time object detection with region proposal networks[J]. IEEE Transactions on Pattern Analysis and Machine Intelligence, 2017, 39(6): 1137-1149. DOI: 10.1109/TPAMI.2016.2577031.

- [13] REDMON J, DIVVALA S, GIRSHICK R, et al. You only look once: Unified, real-time object detection[C]//2016 IEEE Conference on Computer Vision and Pattern Recognition (CVPR). 2016: 779-788. DOI: 10.1109/CVPR.2016.91.

- [14] HE K, GKIOXARI G, DOLLÁR P, et al. Mask R-CNN[C]//2017 IEEE International Conference on Computer Vision (ICCV). 2017: 2980-2988. DOI: 10.1109/ICCV.2017.322.

- [15] MINAEE S, BOYKOV Y, PORIKLI F, et al. Image segmentation using deep learning: A survey[J]. IEEE Transactions on Pattern Analysis and Machine Intelligence, 2022, 44(7): 3523-3542. DOI: 10.1109/TPAMI.2021.3059968.

- [16] VASWANI A, SHAZEER N, PARMAR N, et al. Attention is all you need[C]//Advances in Neural Information Processing Systems (NeurIPS). 2017: 5998-6008. arXiv: 1706.03762.

- [17] LIU Z, LIN Y, CAO Y, et al. Swin Transformer: Hierarchical vision transformer using shifted windows[C]//2021 IEEE/CVF International Conference on Computer Vision (ICCV). 2021: 9992-10002. DOI: 10.1109/ICCV48922.2021.00986.

- [18] WANG W, XIE E, LI X, et al. Pyramid vision transformer: A versatile backbone for dense prediction without convolutions[C]//2021 IEEE/CVF International Conference on Computer Vision (ICCV). 2021: 548-558. DOI: 10.1109/ICCV48922.2021.00061.

- [19] DAO T, FU D Y, ERMON S, et al. FlashAttention: Fast and memory-efficient exact attention with IO-awareness[C]//Advances in Neural Information Processing Systems (NeurIPS). 2022. arXiv: 2205.14135.

- [20] ZHANG H, CISSÉ M, DAUPHIN Y N, et al. mixup: Beyond empirical risk minimization[C]//International Conference on Learning Representations (ICLR). 2018. arXiv: 1710.09412.

- [21] TOUVRON H, CORD M, DOUZE M, et al. Training data-efficient image transformers & distillation through attention[C]//Proceedings of the 38th International Conference on Machine Learning (ICML). PMLR, 2021, 139: 10347-10357. arXiv: 2012.12877.

- [22] LIU Z, MAO H, WU C Y, et al. A ConvNet for the 2020s[C]//2022 IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR). 2022: 11966-11976. DOI: 10.1109/CVPR52688.2022.01167.

- [23] HE K, FAN H, WU Y, et al. Momentum contrast for unsupervised visual representation learning[C]//2020 IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR). 2020: 9726-9735. DOI: 10.1109/CVPR42600.2020.00975.

- [24] HE K, CHEN X, XIE S, et al. Masked autoencoders are scalable vision learners[C]//2022 IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR). 2022: 15979-15988. DOI: 10.1109/CVPR52688.2022.01553.

- [25] CARON M, TOUVRON H, MISRA I, et al. Emerging properties in self-supervised vision transformers[C]//2021 IEEE/CVF International Conference on Computer Vision (ICCV). 2021: 9630-9640. DOI: 10.1109/ICCV48922.2021.00951.

- [26] KIRILLOV A, MINTUN E, RAVI N, et al. Segment anything[C]//2023 IEEE/CVF International Conference on Computer Vision (ICCV). 2023: 3992-4003. DOI: 10.1109/ICCV51070.2023.00371.

- [27] HAN K, WANG Y, CHEN H, et al. A survey on vision transformer[J]. IEEE Transactions on Pattern Analysis and Machine Intelligence, 2023, 45(1): 87-110. DOI: 10.1109/TPAMI.2022.3152247.

- [28] CARION N, MASSA F, SYNNAEVE G, et al. End-to-end object detection with transformers[C]//Computer Vision – ECCV 2020. Cham: Springer, 2020: 213-229. DOI: 10.1007/978-3-030-58452-8_13.

- [29] KHAN A, SOHAIL A, ZAHOORA U, et al. A survey of the recent architectures of deep convolutional neural networks[J]. Artificial Intelligence Review, 2020, 53(8): 5455-5516. DOI: 10.1007/s10462-020-09825-6.

- [30] ZHU X X, TUIA D, MOU L, et al. Deep learning in remote sensing: A comprehensive review and list of resources[J]. IEEE Geoscience and Remote Sensing Magazine, 2017, 5(4): 8-36. DOI: 10.1109/MGRS.2017.2762307.

- [31] MA L, LIU Y, ZHANG X, et al. Deep learning in remote sensing applications: A meta-analysis and review[J]. ISPRS Journal of Photogrammetry and Remote Sensing, 2019, 152: 166-177. DOI: 10.1016/j.isprsjprs.2019.04.015.
