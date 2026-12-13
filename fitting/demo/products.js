// 데모용 장바구니. 실측은 상품 페이지에 적힌 값을 그대로 옮겼다 (12/12 확인).
// 이미지는 쇼핑몰 서버에서 바로 불러온다. 저장소에는 이미지 파일을 올리지 않는다.

export const DEMO_PRODUCTS = [
  {
    id: 'musinsa-2754627',
    mall: '무신사',
    name: '하드코어 해피니스 와플 버튼 긴소매',
    url: 'https://www.musinsa.com/products/2754627',
    category: 'top',
    sizeTable: { category: 'top', unit: 'cm', sizes: { FREE: { length: 54, shoulder: 38, chest: 40, sleeve: 59 } } },
    selectedSize: 'FREE',
    images: [
      'https://image.msscdn.net/images/goods_img/20220830/2754627/2754627_1_500.jpg',
      'https://image.msscdn.net/images/prd_img/20220830/2754627/detail_2754627_1_500.jpg',
      'https://image.msscdn.net/images/prd_img/20220830/2754627/detail_2754627_2_500.jpg',
      'https://image.msscdn.net/images/prd_img/20220830/2754627/detail_2754627_3_500.jpg',
      'https://image.msscdn.net/images/prd_img/20220830/2754627/detail_2754627_4_500.jpg',
      'https://image.msscdn.net/images/prd_img/20220830/2754627/detail_2754627_7_500.jpg',
    ],
  },
  {
    id: 'musinsa-1446348',
    mall: '무신사',
    name: '무신사 스탠다드 크루 넥 긴소매 티셔츠',
    url: 'https://www.musinsa.com/products/1446348',
    category: 'top',
    sizeTable: {
      category: 'top',
      unit: 'cm',
      sizes: {
        S: { length: 69.5, shoulder: 47, chest: 51, sleeve: 60.5 },
        M: { length: 71, shoulder: 48.5, chest: 53.5, sleeve: 61.5 },
        L: { length: 72.5, shoulder: 50, chest: 56, sleeve: 62.5 },
        XL: { length: 74, shoulder: 51.5, chest: 58.5, sleeve: 63.5 },
        '2XL': { length: 75, shoulder: 53, chest: 61, sleeve: 64 },
      },
    },
    selectedSize: 'M',
    // 착용컷만 있는 상품 (단독컷 없음 처리 확인용)
    images: [
      'https://image.msscdn.net/images/goods_img/20200514/1446348/1446348_17049484666627_500.jpg',
      'https://image.msscdn.net/images/prd_img/20200514/1446348/detail_1446348_12_500.jpg',
      'https://image.msscdn.net/images/prd_img/20200514/1446348/detail_1446348_13_500.jpg',
      'https://image.msscdn.net/images/prd_img/20200514/1446348/detail_1446348_15_500.jpg',
    ],
  },
  {
    id: '29cm-4384099',
    mall: '29CM',
    name: '에이치모드 신치백 워시드 팬츠',
    url: 'https://www.29cm.co.kr/products/4384099',
    category: 'bottom',
    sizeTable: {
      category: 'bottom',
      unit: 'cm',
      sizes: {
        S: { length: 102, waist: 35, hip: 51, rise: 27.5, thigh: 31, hem: 25 },
        M: { length: 105, waist: 36.5, hip: 53, rise: 28, thigh: 32, hem: 25.5 },
        L: { length: 106, waist: 38.5, hip: 55, rise: 29, thigh: 33, hem: 26.5 },
      },
    },
    selectedSize: 'M',
    images: [
      'https://img.29cm.co.kr/item/202611/11f1e3e1e29b215aaa2d753fa639a778.jpg',
      'https://img.29cm.co.kr/item/202611/11f1e3e29728bee9aa2d6b997934ca8e.jpg',
      'https://img.29cm.co.kr/item/202611/11f1e3e204509545aa2d2d30669a3c65.jpg',
      'https://img.29cm.co.kr/item/202611/11f1e3e221ed9b63b7a8336dc0d86e39.jpg',
      'https://img.29cm.co.kr/item/202611/11f1e3e22582a90bb7a895e37f02ceea.jpg',
    ],
  },
  {
    id: '29cm-3503925',
    mall: '29CM',
    name: '인템포무드 카프 셔링 데님 팬츠',
    url: 'https://www.29cm.co.kr/products/3503925',
    category: 'bottom',
    sizeTable: {
      category: 'bottom',
      unit: 'cm',
      sizes: {
        M: { length: 106, waist: 39.5, thigh: 34, rise: 31.5, hem: 27.5 },
        L: { length: 107, waist: 42, thigh: 35.5, rise: 32, hem: 28.5 },
        XL: { length: 108, waist: 44.5, thigh: 37, rise: 32.5, hem: 29.5 },
      },
    },
    selectedSize: 'M',
    images: [
      'https://img.29cm.co.kr/item/202509/11f0936c94fee886be1789743232b3a9.jpg',
      'https://img.29cm.co.kr/item/202509/11f0936c94fe9a9694a225fb59f8d5e9.jpg',
      'https://img.29cm.co.kr/item/202509/11f0936c94fee884be17717d12ab4c90.jpg',
    ],
  },
];
